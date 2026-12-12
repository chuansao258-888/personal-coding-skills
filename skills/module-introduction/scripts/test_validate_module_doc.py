from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from validate_module_doc import find_fence_errors, mask_markdown_code, validate_document


VALID_DOCUMENT = """# 限流模块

## 架构

~~~mermaid
flowchart LR
    A --> B
~~~

![架构图](assets/rate-limit.png)

## 覆盖台账

| 类别 | 证据 |
|---|---|
| 入口 | `EntryRateLimiter` |
"""


class FenceValidationTest(unittest.TestCase):
    def test_accepts_matching_backtick_and_tilde_fences(self) -> None:
        self.assertEqual([], find_fence_errors(["```java", "x", "```"]))
        self.assertEqual([], find_fence_errors(["~~~~mermaid", "A --> B", "~~~~"]))

    def test_rejects_mismatched_fence_types(self) -> None:
        errors = find_fence_errors(["```java", "x", "~~~"])

        self.assertEqual(["unclosed '```' fence opened on line 1"], errors)

    def test_masks_fenced_and_inline_code_but_preserves_prose_and_lines(self) -> None:
        source = "before `{{inline}}`\n```text\n{{fenced}}\n```\nafter {{prose}}\n"

        masked = mask_markdown_code(source)

        self.assertEqual(source.count("\n"), masked.count("\n"))
        self.assertNotIn("{{inline}}", masked)
        self.assertNotIn("{{fenced}}", masked)
        self.assertIn("{{prose}}", masked)


class DocumentValidationTest(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_directory = tempfile.TemporaryDirectory()
        self.root = Path(self.temp_directory.name)

    def tearDown(self) -> None:
        self.temp_directory.cleanup()

    def write_document(self, content: str) -> Path:
        document = self.root / "module.md"
        document.write_text(content, encoding="utf-8")
        return document

    def test_accepts_valid_document_and_existing_relative_image(self) -> None:
        assets = self.root / "assets"
        assets.mkdir()
        (assets / "rate-limit.png").write_bytes(b"png-test-double")
        document = self.write_document(VALID_DOCUMENT)

        errors, warnings = validate_document(document, allow_no_mermaid=False)

        self.assertEqual([], errors)
        self.assertEqual([], warnings)

    def test_rejects_missing_mermaid_placeholder_and_missing_image(self) -> None:
        document = self.write_document(
            "# 模块\n\n![图](assets/missing.png)\n\n## 覆盖台账\n\n待回填\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        rendered = "\n".join(errors)
        self.assertIn("missing a Mermaid", rendered)
        self.assertIn("unresolved placeholder", rendered)
        self.assertIn("referenced image does not exist", rendered)

    def test_rejects_literal_secret_temporary_image_and_trailing_space(self) -> None:
        document = self.write_document(
            "# 模块  \n\n```mermaid\nA --> B\n```\n\n"
            "![图](data:image/png;base64,abc)\n\n## 证据索引\n\n"
            "Authorization: Bearer abcdefghijklmnopqrstuvwxyz\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        rendered = "\n".join(errors)
        self.assertIn("trailing whitespace", rendered)
        self.assertIn("possible literal secret", rendered)
        self.assertIn("forbidden temporary or tool-local reference", rendered)

    def test_allows_documented_template_variables_inside_code(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "模板变量是 `{{userInput}}`。\n\n"
            "```text\n{{intentPath}}\n```\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        self.assertEqual([], errors)

    def test_rejects_moustache_placeholder_in_prose(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "模块名称：{{module_name}}\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        self.assertIn("unresolved placeholder", "\n".join(errors))

    def test_ignores_placeholder_words_inside_code(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "示例配置写作 `TBD`。\n\n```text\n待回填\n```\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        self.assertEqual([], errors)

    def test_ignores_image_syntax_inside_code(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "```markdown\n![图](assets/example.png)\n```\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        self.assertEqual([], errors)

    def test_checks_relative_links_but_not_external_anchor_or_code_links(self) -> None:
        (self.root / "appendix.md").write_text("# 附录\n", encoding="utf-8")
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "[附录](appendix.md#参数) [外链](https://example.com/x.md) [锚点](#证据索引)\n"
            "[失效](missing.md)\n\n`[示例](also-missing.md)`\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        self.assertEqual([f"{document}: broken relative link: missing.md"], errors)

    def test_rejects_private_paths_and_tool_local_markers(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            # Assembled at runtime so this source file holds no literal private path.
            + "C:\\" + "Users\\alice\\repo、C:/" + "Users/bob/repo、/" + "Users/carol/x、/"
            + "home/dave/x、"
            "tmp/claude-tool-results/a.txt\n\n"
            "占位示例 /home/user/project 与 /Users/example/project 允许。\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        rendered = "\n".join(errors)
        for user in ("alice", "bob", "carol", "dave"):
            self.assertIn(user, rendered)
        self.assertNotIn("/home/user", rendered)
        self.assertNotIn("/Users/example", rendered)
        self.assertIn("claude-tool-results", rendered)

    def test_detects_private_paths_adjacent_to_chinese_text(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            # Assembled at runtime so this source file holds no literal private path.
            + "位于/" + "home/alice/x、路径C:" + "\\" + "Users\\bob\\repo。\n\n"
            "## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)

        rendered = "\n".join(errors)
        self.assertIn("alice", rendered)
        self.assertIn("bob", rendered)

    def test_allows_claude_settings_but_rejects_narrowed_temp_markers(self) -> None:
        document = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "配置见 `.claude/settings.json`。\n\n## 证据索引\n\n已核实。\n"
        )

        errors, _ = validate_document(document, allow_no_mermaid=False)
        self.assertEqual([], errors)

        flagged = self.root / "flagged.md"
        flagged.write_text(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "缓存 .claude/projects/cache 与 .claude/emulator-look 为临时路径。\n\n"
            "## 证据索引\n\n已核实。\n",
            encoding="utf-8",
        )

        errors, _ = validate_document(flagged, allow_no_mermaid=False)

        rendered = "\n".join(errors)
        self.assertIn(".claude/projects/", rendered)
        self.assertIn(".claude/emulator-look", rendered)

    def test_warns_only_for_strong_claims_in_prose(self) -> None:
        weak = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "当前默认最多重试 3 次，超时后异步完成。`总是`\n\n## 证据索引\n\n已核实。\n"
        )
        _, weak_warnings = validate_document(weak, allow_no_mermaid=False)
        self.assertEqual([], weak_warnings)

        strong = self.write_document(
            "# 模块\n\n```mermaid\nA --> B\n```\n\n"
            "写入总是原子的，保证零丢失。\n\n## 证据索引\n\n已核实。\n"
        )
        _, strong_warnings = validate_document(strong, allow_no_mermaid=False)
        self.assertEqual(1, len(strong_warnings))
        self.assertIn("总是=1", strong_warnings[0])
        self.assertIn("原子=1", strong_warnings[0])
        self.assertIn("零丢失=1", strong_warnings[0])


if __name__ == "__main__":
    unittest.main()
