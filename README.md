# Personal Coding Skills

[![Validate skills](https://github.com/chuansao258-888/personal-coding-skills/actions/workflows/validate-skills.yml/badge.svg)](https://github.com/chuansao258-888/personal-coding-skills/actions/workflows/validate-skills.yml)

- [中文说明](#中文说明)
- [English Guide](#english-guide)

每个技能的细则只写在它自己的 `SKILL.md` 中；本 README 只做导航。
Each skill's rules live only in its own `SKILL.md`; this README only navigates.

---

## 中文说明

### 1. 项目定位

七个协作的编码 Agent 技能，覆盖仓库规范初始化、规划、实现、独立评审、受控修复、CLI 编排和模块文档。按项目规模分三档：

| 档位 | 适用 | 使用的规则 |
|---|---|---|
| Lite | 脚本、快速原型、短期作业 | `.gitignore` 与一页 `AGENTS.md` |
| Standard | 常规工程项目 | 加 [`ENGINEERING_STANDARDS.md`](ENGINEERING_STANDARDS.md)（`CLEAN`…`EVID`、`DOC-01`，含基础层与门禁 `FOUND-01`–`FOUND-05`）、**硬门禁（lint、钩子、只减不增扫描，最高优先级）**、分支与评审规则 |
| Full | 长期核心项目、产品交付、需验收项目 | 再加 `DOC-02`–`DOC-07` 文档体系与 PRD / Tech Spec / Test Report；有文档树时适用 `DOC-08` 按需加载 |

### 2. 工作流

```mermaid
flowchart TD
    A["agent-guidelines-init"] --> B["feature-planner"]
    B --> C{"Plan Review<br/>最多 1 轮"}
    C -->|"P1：planner 原地修订"| B
    C -->|"ACCEPT / ACCEPT_WITH_NOTES"| D["feature-implementer"]
    D --> E{"cross-review"}
    E -->|"仅 P2/P3"| N["ACCEPT_WITH_NOTES"]
    E -->|"ACCEPT"| G["Checkpoint Commit"]
    N --> G
    E -->|"P1：APPLY-REVIEW-FIX"| F["apply-review-fix"]
    F -->|"确定性修复"| X["AUTO-CLOSED"]
    X --> E
    F -->|"逻辑修复：冻结范围复审"| E
    F -->|"DISPUTED"| U["用户 / 编排者裁定"]
    E -->|"超过轮次上限<br/>Medium 1 轮 / Large 2 轮"| S["ESCALATED"]
    S --> U
    U -->|"ACCEPT_WITH_WAIVER"| G
    U -->|"REJECT / 人工接管"| B
    G --> M["module-introduction"]
```

只有 P1 阻塞验收；第 2 轮起复审只核对原 P1 和修复 diff，不对未改动代码追加 Finding。

### 3. 技能总览

| 技能 | 一句话 |
|---|---|
| [`agent-guidelines-init`](skills/agent-guidelines-init/SKILL.md) | 按 Lite / Standard / Full 初始化 Git、忽略规则、工程规范与 `AGENTS.md`；并可轻量升级已初始化仓库的规范 |
| [`feature-planner`](skills/feature-planner/SKILL.md) | Small 免计划、Medium 写裁定、Large 写完整计划与阶段边界，并过 Documentation Architecture Gate、附 Documentation Contract |
| [`cross-review`](skills/cross-review/SKILL.md) | 六字段 Finding、仅 P1 阻塞、轮次上限、冻结复审与争议上抛；并核对 Documentation Contract 与文档/代码一致性 |
| [`apply-review-fix`](skills/apply-review-fix/SKILL.md) | 在边界内最小修复 P1，返回 `READY_FOR_REVIEW` / `AUTO_CLOSE_CANDIDATE` / `DISPUTED` 等状态 |
| [`feature-implementer`](skills/feature-implementer/SKILL.md) | 实现已接受的阶段、裁定或派工，交付 `IMPLEMENTED_PENDING_REVIEW`；只加载当前计划与相关契约，同阶段落实文档变更 |
| [`cli-agent-orchestration`](skills/cli-agent-orchestration/SKILL.md) | 编排者掌握方向与验收，按不相交文件集并行派工，批量验证；把基础规则变成不可绕过的门禁（[门禁目录](skills/cli-agent-orchestration/references/enforcement-gates.md)，含可运行模板与接入步骤） |
| [`module-introduction`](skills/module-introduction/SKILL.md) | Brief / Deep / Interview 三档中文模块文档，按证据核验当前实现 |

### 4. 安装、链接、更新与发布

```powershell
git clone https://github.com/chuansao258-888/personal-coding-skills.git
Set-Location .\personal-coding-skills
.\scripts\validate-skills.ps1

# 默认链接到 $HOME\.codex\skills；其他 Agent 用 -DiscoveryRoot
.\scripts\link-skills.ps1 -ReplaceExisting
.\scripts\link-skills.ps1 -DiscoveryRoot (Join-Path $HOME '.claude\skills') -ReplaceExisting
```

- 只按单个技能建 Junction；Agent 的 `skills` 父目录保持为普通目录，**不要**把整个父目录链接到本仓库 `skills/`，否则客户端缓存（如 `synced/`、`.trash/`）会写进仓库。
- 同一 Agent 若同时扫描专属目录和 `.agents\skills`，只链接其中一处，避免重复挂载。
- Qwen Code 使用 `qwen skills link -s user <仓库内单个技能目录> --consent`。
- 脚本会先验证、备份同名目录、失败时恢复，且只处理清单中的技能；`-Mode Copy` 不会实时同步。

```powershell
.\scripts\update-skills.ps1        # 仅干净工作树，git pull --ff-only 后自动验证

git status --short --branch
.\scripts\validate-skills.ps1
git add -- skills\<skill-name> README.md
git diff --cached --check
git commit -m "feat(<skill-name>): describe the change"
git push                           # 仅在确认无秘密与私有路径后
```

### 5. 验证、CI、安全与许可

`.\scripts\validate-skills.ps1`（或 `python scripts/validate_skills.py`）与 CI 一致，检查：

- `skills/` 下每个一级目录（含隐藏目录）都在 [`skills-manifest.json`](skills-manifest.json) 中；
- frontmatter 只有 `name` 和 `description`，名称、目录与 metadata 一致；`agents/openai.yaml` 引用对应 `$skill`；
- `SKILL.md` 超过 10 KB 警告、超过 14 KB 或 500 行报错；
- 屏蔽代码块后的相对链接全部存在；UTF-8、无尾随空格、无 `C:\Users\<name>`、`/Users/<name>`、`/home/<name>` 私密路径；
- 工程规范与模板的稳定 Rule ID 完整，且从 `Precedence And Compliance` 到 `Evidence` 的公共核心逐字一致；
- `module-introduction` 文档校验器的单元测试全部通过。

只发布清单中的七个技能；不发布 `.system`、客户端缓存、第三方技能副本、秘密、私有日志、用户数据或 provider 载荷。新增技能需同时更新清单、中英文 README 与验证证据。

本仓库采用 [MIT License](LICENSE)。

---

## English Guide

### 1. Purpose

Seven cooperating coding-agent skills for repository guidance, planning, implementation, independent review, bounded repair, CLI orchestration, and module documentation. Projects pick one of three modes:

| Mode | For | Rules used |
|---|---|---|
| Lite | scripts, quick prototypes, short assignments | `.gitignore` and a one-page `AGENTS.md` |
| Standard | regular engineering projects | adds [`ENGINEERING_STANDARDS.md`](ENGINEERING_STANDARDS.md) (`CLEAN`…`EVID`, `DOC-01`, including the foundation layer and gates `FOUND-01`–`FOUND-05`), **hard gates (lint, hooks, ratchet; highest priority)**, branch and review rules |
| Full | long-lived core projects, product delivery, acceptance-judged work | adds the `DOC-02`–`DOC-07` documentation system and PRD / Tech Spec / Test Report; `DOC-08` progressive context loading applies whenever a documentation tree exists |

### 2. Workflow

```mermaid
flowchart TD
    A["agent-guidelines-init"] --> B["feature-planner"]
    B --> C{"Plan Review<br/>max 1 round"}
    C -->|"P1: planner revises in place"| B
    C -->|"ACCEPT / ACCEPT_WITH_NOTES"| D["feature-implementer"]
    D --> E{"cross-review"}
    E -->|"P2/P3 only"| N["ACCEPT_WITH_NOTES"]
    E -->|"ACCEPT"| G["Checkpoint Commit"]
    N --> G
    E -->|"P1: APPLY-REVIEW-FIX"| F["apply-review-fix"]
    F -->|"deterministic fix"| X["AUTO-CLOSED"]
    X --> E
    F -->|"logic fix: frozen-scope re-review"| E
    F -->|"DISPUTED"| U["user / orchestrator decides"]
    E -->|"round limit reached<br/>Medium 1 / Large 2"| S["ESCALATED"]
    S --> U
    U -->|"ACCEPT_WITH_WAIVER"| G
    U -->|"REJECT / manual takeover"| B
    G --> M["module-introduction"]
```

Only P1 blocks acceptance. From round 2 a re-review checks only the original P1s and the fix diff, and adds no findings on unchanged code.

### 3. Skill Catalog

| Skill | One line |
|---|---|
| [`agent-guidelines-init`](skills/agent-guidelines-init/SKILL.md) | Lite / Standard / Full setup of Git, ignore rules, the engineering standard, and `AGENTS.md`; also upgrades an already-initialized repository |
| [`feature-planner`](skills/feature-planner/SKILL.md) | Small needs no plan, Medium a ruling, Large a full plan with phase boundaries, the Documentation Architecture Gate, and a Documentation Contract |
| [`cross-review`](skills/cross-review/SKILL.md) | Six-field findings, P1-only blocking, round limits, frozen re-review, escalation; also checks the Documentation Contract and document/code consistency |
| [`apply-review-fix`](skills/apply-review-fix/SKILL.md) | Minimal in-boundary P1 fixes returning `READY_FOR_REVIEW`, `AUTO_CLOSE_CANDIDATE`, `DISPUTED`, and more |
| [`feature-implementer`](skills/feature-implementer/SKILL.md) | Implements an accepted phase, ruling, or dispatch; hands off `IMPLEMENTED_PENDING_REVIEW`; loads only the current plan and related contracts and applies documentation changes in the same phase |
| [`cli-agent-orchestration`](skills/cli-agent-orchestration/SKILL.md) | The orchestrator owns direction and acceptance, dispatches file-disjoint lanes, verifies per batch, and turns foundation rules into gates nobody can skip ([gate catalogue](skills/cli-agent-orchestration/references/enforcement-gates.md), with runnable templates and adoption steps) |
| [`module-introduction`](skills/module-introduction/SKILL.md) | Brief / Deep / Interview Chinese module docs verified against current code |

### 4. Install, Link, Update, Publish

```powershell
git clone https://github.com/chuansao258-888/personal-coding-skills.git
Set-Location .\personal-coding-skills
.\scripts\validate-skills.ps1

# Links into $HOME\.codex\skills by default; use -DiscoveryRoot for other agents
.\scripts\link-skills.ps1 -ReplaceExisting
.\scripts\link-skills.ps1 -DiscoveryRoot (Join-Path $HOME '.claude\skills') -ReplaceExisting
```

- Link each skill individually. Keep each agent's `skills` parent a real directory. **Never** link the whole parent to this repository's `skills/`, or client caches (such as `synced/` and `.trash/`) end up in the repository.
- If an agent scans both its own directory and `.agents\skills`, link only one of them to avoid duplicate mounts.
- Qwen Code uses `qwen skills link -s user <one skill directory in this repo> --consent`.
- The script validates first, backs up existing same-name folders, restores them on failure, and touches only manifest skills. `-Mode Copy` does not sync live.

```powershell
.\scripts\update-skills.ps1        # clean worktree only; git pull --ff-only, then validates

git status --short --branch
.\scripts\validate-skills.ps1
git add -- skills\<skill-name> README.md
git diff --cached --check
git commit -m "feat(<skill-name>): describe the change"
git push                           # only after checking for secrets and private paths
```

### 5. Validation, CI, Security, License

`.\scripts\validate-skills.ps1` (or `python scripts/validate_skills.py`) matches CI and checks that:

- every first-level directory under `skills/`, hidden ones included, is in [`skills-manifest.json`](skills-manifest.json);
- frontmatter has only `name` and `description`; names, folders, and metadata agree; `agents/openai.yaml` mentions its `$skill`;
- a `SKILL.md` above 10 KB warns, and one above 14 KB or 500 lines fails;
- relative links resolve with code blocks masked; text is UTF-8 with no trailing whitespace and no `C:\Users\<name>`, `/Users/<name>`, or `/home/<name>` private paths;
- the standard and its template carry every stable rule ID, and their shared core from `Precedence And Compliance` to `Evidence` is identical;
- the `module-introduction` document validator's unit tests pass.

Publish only the seven manifest skills; never `.system`, client caches, copied third-party skills, secrets, private logs, user data, or provider payloads. A new skill needs a manifest entry, paired README text, and validation evidence.

Released under the [MIT License](LICENSE).

---

## References

- [OpenAI Codex: Build skills](https://learn.chatgpt.com/docs/build-skills)
- [Agent Skills specification](https://agentskills.io/)
- [Matt Pocock's Grilling skill](https://github.com/mattpocock/skills/tree/main/skills/productivity/grilling)
- [Superpowers agentic skills framework](https://github.com/obra/superpowers)
- [Repository engineering standards](ENGINEERING_STANDARDS.md)
- [Reusable engineering standards template](skills/agent-guidelines-init/assets/ENGINEERING_STANDARDS.template.md)
- [GitHub repository](https://github.com/chuansao258-888/personal-coding-skills)
