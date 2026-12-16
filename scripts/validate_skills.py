#!/usr/bin/env python3
"""Validate the published coding-agent skills without third-party dependencies."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path


NAME_RE = re.compile(r"^[a-z0-9-]{1,64}$")
LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")
FRONTMATTER_RE = re.compile(r"\A---\r?\n(.*?)\r?\n---\r?\n", re.DOTALL)
KEY_RE = re.compile(r"^([A-Za-z0-9_-]+):\s*(.*)$")
PRIVATE_PATH_RE = re.compile(
    r"(?:(?<![A-Za-z0-9_])[A-Za-z]:[\\/]+Users[\\/]+|(?<![A-Za-z0-9_.~])/Users/|(?<![A-Za-z0-9_.~])/home/)"
    r"([^\\/\s`'\"<>()\[\]|]*)"
)
PLACEHOLDER_USER_NAMES = {"", "user", "username", "example", "me", "you", "name", "runner"}
FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")
INLINE_CODE_RE = re.compile(r"`+[^`\n]*`+")
SKILL_MD_WARN_BYTES = 10 * 1024
SKILL_MD_MAX_BYTES = 14 * 1024
SKILL_MD_MAX_LINES = 500
STANDARD_CORE_START = "## Precedence And Compliance"
STANDARD_CORE_END_AFTER = "## Evidence"
RULE_ID_RE = re.compile(r"^### ([A-Z][A-Z0-9]*-[0-9]{2})\b", re.MULTILINE)
PROJECT_PLACEHOLDER_RE = re.compile(r"<[A-Z][A-Z0-9_]+>")
REQUIRED_STANDARD_RULE_IDS = {
    "CLEAN-01",
    "CLEAN-02",
    "CLEAN-03",
    "CLEAN-04",
    "CLEAN-05",
    "CLEAN-06",
    "LOGIC-01",
    "LOGIC-02",
    "LOGIC-03",
    "SIMP-01",
    "SIMP-02",
    "SIMP-03",
    "ARC-01",
    "ARC-02",
    "ARC-03",
    "CONS-01",
    "CONS-02",
    "FOUND-01",
    "FOUND-02",
    "FOUND-03",
    "FOUND-04",
    "FOUND-05",
    "ERR-01",
    "ERR-02",
    "ERR-03",
    "TEST-01",
    "TEST-02",
    "TEST-03",
    "SEC-01",
    "OBS-01",
    "DOC-01",
    "DOC-02",
    "DOC-03",
    "DOC-04",
    "DOC-05",
    "DOC-06",
    "DOC-07",
    "DOC-08",
    "CHANGE-01",
    "CHANGE-02",
    "EVID-01",
}


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def read_utf8(path: Path, errors: list[str]) -> str | None:
    try:
        return path.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        fail(errors, f"{path}: not valid UTF-8 ({exc})")
        return None


def parse_frontmatter(path: Path, text: str, errors: list[str]) -> dict[str, str]:
    match = FRONTMATTER_RE.match(text)
    if not match:
        fail(errors, f"{path}: missing YAML frontmatter delimited by ---")
        return {}

    fields: dict[str, str] = {}
    for line in match.group(1).splitlines():
        key_match = KEY_RE.match(line)
        if not key_match:
            fail(errors, f"{path}: unsupported frontmatter line: {line!r}")
            continue
        key, value = key_match.groups()
        fields[key] = value.strip().strip('"\'')
    return fields


def check_trailing_whitespace(path: Path, text: str, errors: list[str]) -> None:
    for line_number, line in enumerate(text.splitlines(), start=1):
        if line.endswith((" ", "\t")):
            fail(errors, f"{path}:{line_number}: trailing whitespace")


def mask_markdown_code(text: str) -> str:
    """Blank fenced and inline code so examples never count as links."""
    masked: list[str] = []
    opening: tuple[str, int] | None = None
    for line in text.splitlines():
        match = FENCE_RE.match(line)
        if match:
            marker = match.group(1)
            if opening is None:
                opening = (marker[0], len(marker))
            elif marker[0] == opening[0] and len(marker) >= opening[1]:
                opening = None
            masked.append("")
            continue
        masked.append("" if opening is not None else INLINE_CODE_RE.sub("", line))
    return "\n".join(masked)


def check_private_paths(path: Path, text: str, errors: list[str]) -> None:
    for match in PRIVATE_PATH_RE.finditer(text):
        user = match.group(1)
        if user.startswith(("$", "%", "{")) or user.lower() in PLACEHOLDER_USER_NAMES:
            continue
        line = text.count("\n", 0, match.start()) + 1
        fail(errors, f"{path}:{line}: contains a private machine-specific path")


def check_skill_size(path: Path, text: str, errors: list[str], warnings: list[str]) -> None:
    size = len(text.encode("utf-8"))
    if size > SKILL_MD_MAX_BYTES:
        fail(errors, f"{path}: {size} bytes exceeds the {SKILL_MD_MAX_BYTES}-byte limit")
    elif size > SKILL_MD_WARN_BYTES:
        warnings.append(f"{path}: {size} bytes exceeds the {SKILL_MD_WARN_BYTES}-byte target")
    if len(text.splitlines()) > SKILL_MD_MAX_LINES:
        fail(errors, f"{path}: exceeds the {SKILL_MD_MAX_LINES}-line progressive-disclosure limit")


def check_registered_directories(
    skills_root: Path, expected_names: list[str], errors: list[str]
) -> None:
    for child in sorted(skills_root.iterdir()):
        if child.is_dir() and child.name not in expected_names:
            fail(errors, f"{child}: directory is not registered in skills-manifest.json")


def standard_core(text: str) -> str | None:
    start = text.find(STANDARD_CORE_START)
    evidence = text.find(STANDARD_CORE_END_AFTER + "\n", start)
    if start < 0 or evidence < 0:
        return None
    end = text.find("\n## ", evidence + len(STANDARD_CORE_END_AFTER))
    return text[start:] if end < 0 else text[start:end]


def check_standard_core_sync(
    standard_path: Path, standard_text: str, template_path: Path, template_text: str,
    errors: list[str],
) -> None:
    standard = standard_core(standard_text)
    template = standard_core(template_text)
    if standard is None or template is None:
        fail(errors, f"{standard_path}: shared core section markers are missing")
    elif standard != template:
        fail(
            errors,
            f"{template_path}: shared core ({STANDARD_CORE_START} .. "
            f"{STANDARD_CORE_END_AFTER}) differs from {standard_path.name}",
        )


def check_relative_links(path: Path, text: str, errors: list[str]) -> None:
    for raw_target in LINK_RE.findall(mask_markdown_code(text)):
        target = raw_target.strip().strip("<>")
        if not target or target.startswith(("#", "http://", "https://", "mailto:")):
            continue
        target_path = target.split("#", 1)[0]
        if not target_path:
            continue
        resolved = (path.parent / target_path).resolve()
        if not resolved.exists():
            fail(errors, f"{path}: broken relative link {target!r}")


def check_engineering_standard(
    path: Path,
    text: str,
    errors: list[str],
    *,
    allow_project_placeholders: bool,
) -> None:
    rule_ids = RULE_ID_RE.findall(text)
    duplicate_ids = sorted({rule_id for rule_id in rule_ids if rule_ids.count(rule_id) > 1})
    if duplicate_ids:
        fail(errors, f"{path}: duplicate rule IDs: {duplicate_ids}")
    missing_ids = sorted(REQUIRED_STANDARD_RULE_IDS.difference(rule_ids))
    if missing_ids:
        fail(errors, f"{path}: missing required rule IDs: {missing_ids}")
    placeholders = sorted(set(PROJECT_PLACEHOLDER_RE.findall(text)))
    if placeholders and not allow_project_placeholders:
        fail(errors, f"{path}: unresolved project placeholders: {placeholders}")


def main() -> int:
    repo_root = Path(__file__).resolve().parents[1]
    manifest_path = repo_root / "skills-manifest.json"
    errors: list[str] = []
    warnings: list[str] = []

    manifest_text = read_utf8(manifest_path, errors)
    if manifest_text is None:
        return 1
    manifest = json.loads(manifest_text)
    entries = manifest.get("skills", [])
    expected_names = [entry["name"] for entry in entries]

    if len(expected_names) != len(set(expected_names)):
        fail(errors, "skills-manifest.json: duplicate skill names")

    skills_root = repo_root / "skills"
    check_registered_directories(skills_root, expected_names, errors)
    discovered = sorted(
        path.name for path in skills_root.iterdir()
        if path.is_dir() and (path / "SKILL.md").is_file()
    )
    if discovered != sorted(expected_names):
        fail(
            errors,
            "Published skill set differs from manifest: "
            f"expected={sorted(expected_names)}, discovered={discovered}",
        )

    for entry in entries:
        name = entry["name"]
        skill_dir = repo_root / entry["path"]
        skill_md = skill_dir / "SKILL.md"
        ui_yaml = skill_dir / "agents" / "openai.yaml"

        if not NAME_RE.fullmatch(name):
            fail(errors, f"{name}: invalid skill name")
        if skill_dir.name != name:
            fail(errors, f"{name}: manifest path folder does not match name")
        if not skill_md.is_file():
            fail(errors, f"{name}: SKILL.md is missing")
            continue

        skill_text = read_utf8(skill_md, errors)
        if skill_text is None:
            continue
        fields = parse_frontmatter(skill_md, skill_text, errors)
        if set(fields) != {"name", "description"}:
            fail(errors, f"{skill_md}: frontmatter must contain only name and description")
        if fields.get("name") != name:
            fail(errors, f"{skill_md}: frontmatter name does not match folder")
        if not fields.get("description"):
            fail(errors, f"{skill_md}: description is empty")
        check_skill_size(skill_md, skill_text, errors, warnings)
        check_trailing_whitespace(skill_md, skill_text, errors)
        check_relative_links(skill_md, skill_text, errors)

        if not ui_yaml.is_file():
            fail(errors, f"{name}: agents/openai.yaml is missing")
        else:
            ui_text = read_utf8(ui_yaml, errors)
            if ui_text is not None:
                check_trailing_whitespace(ui_yaml, ui_text, errors)
                for required in ("display_name:", "short_description:", "default_prompt:"):
                    if required not in ui_text:
                        fail(errors, f"{ui_yaml}: missing {required}")
                if f"${name}" not in ui_text:
                    fail(errors, f"{ui_yaml}: default prompt must mention ${name}")

        for file_path in skill_dir.rglob("*"):
            if file_path.is_file() and file_path.suffix.lower() in {
                ".md", ".yaml", ".yml", ".json", ".py", ".ps1"
            }:
                file_text = read_utf8(file_path, errors)
                if file_text is not None:
                    check_trailing_whitespace(file_path, file_text, errors)
                    check_private_paths(file_path, file_text, errors)
                    if file_path.suffix.lower() == ".md" and file_path != skill_md:
                        check_relative_links(file_path, file_text, errors)

    repository_files = [
        repo_root / "README.md",
        repo_root / "LICENSE",
        repo_root / "ENGINEERING_STANDARDS.md",
        repo_root / "skills-manifest.json",
        repo_root / ".github" / "workflows" / "validate-skills.yml",
        *sorted(path for path in (repo_root / "scripts").glob("*") if path.is_file()),
    ]
    for file_path in repository_files:
        if not file_path.is_file():
            fail(errors, f"{file_path}: required repository file is missing")
            continue
        file_text = read_utf8(file_path, errors)
        if file_text is None:
            continue
        check_trailing_whitespace(file_path, file_text, errors)
        if file_path.name != "validate_skills.py":
            check_private_paths(file_path, file_text, errors)
        if file_path.suffix.lower() == ".md":
            check_relative_links(file_path, file_text, errors)

    standard_path = repo_root / "ENGINEERING_STANDARDS.md"
    standard_text = read_utf8(standard_path, errors) if standard_path.is_file() else None
    if standard_text is not None:
        check_engineering_standard(
            standard_path,
            standard_text,
            errors,
            allow_project_placeholders=False,
        )

    template_path = (
        repo_root
        / "skills"
        / "agent-guidelines-init"
        / "assets"
        / "ENGINEERING_STANDARDS.template.md"
    )
    template_text = read_utf8(template_path, errors) if template_path.is_file() else None
    if template_text is None:
        fail(errors, f"{template_path}: required standards template is missing")
    else:
        check_engineering_standard(
            template_path,
            template_text,
            errors,
            allow_project_placeholders=True,
        )
        if standard_text is not None:
            check_standard_core_sync(
                standard_path, standard_text, template_path, template_text, errors
            )

    for warning in warnings:
        print(f"WARN: {warning}")

    if errors:
        print("Skill validation failed:", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    print(f"Validated {len(entries)} skills: {', '.join(expected_names)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
