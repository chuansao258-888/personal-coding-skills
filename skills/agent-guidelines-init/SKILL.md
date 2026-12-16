---
name: agent-guidelines-init
description: Initialize repository Git when absent, audit local AI-coding ignore rules, and create or update repository-level AGENTS.md guidance in one of three modes - Lite (scripts, prototypes, short assignments), Standard (adds a merged English ENGINEERING_STANDARDS.md with stable Clean Code rule IDs, branch and review rules), or Full (adds the DOC-02 to DOC-07 documentation and product delivery system), with DOC-08 progressive context loading for any project that keeps a documentation tree and a lightweight upgrade path for repositories initialized by an earlier version. Use for repository setup, coding standards, project knowledge/pitfall ledgers, task-branch gates, review closure, documentation pairing, git hygiene, or skill routing.
---

# Agent Guidelines Init

Create or update `AGENTS.md` (and, from Standard mode, `ENGINEERING_STANDARDS.md`) so the repository describes itself to future agents. This is an initializer, not a daily workflow tool.

## Core rules

- Inspect the repository before writing; never emit a generic template blindly.
- Merge into existing `AGENTS.md` and standards; preserve useful rules and stable IDs. Never overwrite wholesale.
- `AGENTS.md` holds operational guidance; detailed code-quality rules live once in `ENGINEERING_STANDARDS.md`. Other surfaces cite rule IDs instead of copying rules.
- Infer commands only from project files or docs; label unknown ones as absent.
- No secrets, private config values, tokens, or raw sensitive payloads.
- Do not add project-local skills unless the user asks. Never push or open PRs.

## Choose the mode

| Mode | Use for | Produce |
|---|---|---|
| **Lite** | scripts, quick prototypes, short-lived assignments | `.gitignore` audit + a one-page `AGENTS.md`: structure, commands, red lines |
| **Standard** | regular engineering projects (default when unsure and the repo has real code) | Lite + hard gates (Gate 4) + `ENGINEERING_STANDARDS.md` (`CLEAN`…`EVID`, `DOC-01`) + knowledge ledger, branch, review, and checkpoint rules |
| **Full** | long-lived core projects, product delivery, acceptance-judged work | Standard + `DOC-02`–`DOC-06` documentation system + `DOC-07` PRD / Tech Spec / Test Report |

State the chosen mode and why. Upgrade only with evidence (CI, multiple modules, contributors, a delivery or acceptance requirement) or the user's request.

Any mode that keeps a documentation tree also applies `DOC-08` progressive context loading; `DOC-02`–`DOC-07` stay Full-only.

## Gate 1: Git init

1. From the target directory run `git rev-parse --show-toplevel`. If it succeeds, use that root; never nest a repository.
2. If no repository exists, run `git init` there, then verify with `git rev-parse --show-toplevel` and `git status --short --branch`.
3. Do not set a remote, commit, change Git config, or rename the default branch.
4. If Git is unavailable or the target is ambiguous, stop and report the blocker.

## Gate 2: AI-coding gitignore

Preserve existing order and rules; append one labelled block only for missing coverage (a broader existing pattern counts). Baseline:

```gitignore
# Local AI coding workflow files
.agents/
.claude/
.zcode/
.agent-workflow/
.codex/
AGENTS.md
CLAUDE.md
GEMINI.md
CONTEXT.md
```

Also add exact patterns for local tool state that is present and untracked (`.cursor/`, `.windsurf/`, `.qwen/`, `.qoder/`, `.gemini/`, `.aider*`, `.mcp.json`). Never blanket-ignore `.github/`, `docs/`, source prompts, or shared AI rules.

Compare with `git ls-files` first: ignoring does not untrack. Never `git rm --cached`, delete, or move a tracked AI file without an explicit request; report tracked exceptions. A shared `ENGINEERING_STANDARDS.md` must not be ignored; an explicitly local one needs a verified ignore rule.

## Gate 3: Engineering standard (Standard and Full)

1. Find any existing canonical engineering, style, architecture, or contributor standard and whether it is tracked.
2. If one exists, keep its IDs and project rules; merge only evidenced missing coverage.
3. Otherwise copy [the English template](assets/ENGINEERING_STANDARDS.template.md) to the repository root as `ENGINEERING_STANDARDS.md`; fill every placeholder from evidence, keep the core rule IDs, drop language sections that do not apply, and add concrete rules for the detected stack.
4. Lite mode skips this gate; Full mode keeps `DOC-02`–`DOC-07`, Standard may drop them. Keep `DOC-08` in any mode that has a documentation tree.
5. Track the standard unless the user wants personal local policy; record the decision in `AGENTS.md`.

The asset is a generation source; the repository-local copy is authoritative.

## Gate 4: Hard gates (Standard and Full, highest priority)

Rules that a tool can check are enforced by tools, not prose (`FOUND-02`). Set the gates up before writing the rest of the guidance:

1. Detect the languages and choose the strongest tool for each: compile-time bans (Rust Clippy `disallowed-methods` with `-D warnings`, strict type checks), syntax-tree lint restriction rules (ESLint `no-restricted-syntax`/`no-restricted-imports`, ast-grep, Ruff banned APIs), and architecture tests. Configure restriction rules only, and make every message name the entry point to use.
2. Add a ratchet scanner with a baseline taken from today's tree, plus repository hooks (pre-commit, commit-msg, pre-merge-commit) and an install script. Also add an agent-harness hook that blocks bypass flags ([gate catalogue](../cli-agent-orchestration/references/enforcement-gates.md)).
3. Prove each gate: introduce one violation and show the non-zero exit, then remove it and show the pass. Record the raw output.
4. Write the gate commands into `AGENTS.md` Build/Test and Red Lines. A new dependency needs a pinned version and a reason.

If a gate cannot be installed, report the mode as incomplete instead of falling back to prose.

## Write AGENTS.md

Start from [the AGENTS.md template](assets/AGENTS.template.md): take the sections the mode needs, replace placeholders from discovery, and keep it concise but specific. Discovery reads existing `AGENTS.md`/`CLAUDE.md`, standards, READMEs (all languages), manifests, build/test/lint config, CI, `docs/`, ADRs, and `.gitignore`.

Load on demand:

- [Documentation standard](references/documentation-standard.md): sections 1–8 cover layout, document types, status lines, rule tables, and archive policy (`DOC-02`–`DOC-06`, Full); sections 9–13 cover ownership, the routing index, context loading, size guidance, and documentation operations (`DOC-08`, any project with a documentation tree).
- [Product delivery documents](references/product-delivery-docs.md): PRD, Tech Spec, and Test Report templates with traceability (`DOC-07`, Full).

When the repository has localized docs, state the exact pairing convention (for example `README.md` + `README.zh-CN.md`), which docs are exempt (often `AGENTS.md`), and that every update changes all paired versions in the same phase.

When the repository develops reusable skills, add: use the global `$skill-creator` before changing a skill; keep `SKILL.md` concise with details in `references/`; no extra README or changelog inside a skill; validate with the repository's validator (for example `scripts/validate_skills.py`); refresh `agents/openai.yaml` when metadata goes stale.

## Upgrade an initialized repository

Linked skills update on their own, but a repository's own `AGENTS.md`,
`ENGINEERING_STANDARDS.md`, and `docs/` do not. When a project was initialized
by an earlier version of these skills:

1. Report the missing rule IDs (for example `DOC-08`) and the sections the
   current mode needs; never rewrite what already exists.
2. Merge only the new rules into the project's standard, keep its custom rules
   and IDs, and keep the shared core identical to the template.
3. Check the documentation index and routing table; add missing rows instead of
   restructuring the tree.
4. Report the upgrade in the handoff and leave it uncommitted.

A planning run never restructures a project's documentation system; an upgrade
is its own request.

## Validate

```powershell
git rev-parse --show-toplevel
git diff --check -- AGENTS.md .gitignore ENGINEERING_STANDARDS.md
git check-ignore -v --no-index .agents/__probe__
git check-ignore -v --no-index .codex/__probe__
git check-ignore -v --no-index AGENTS.md
Select-String -Path .\ENGINEERING_STANDARDS.md -Pattern '<[A-Z0-9_]+>'
```

Also check: `git check-ignore --no-index ENGINEERING_STANDARDS.md` matches nothing for a shared standard; rule IDs are unique; fences balance; relative links resolve; the language profile matches the files present; `git status --short --branch`.

## Handoff

Report: mode and reason; whether `git init` ran and the verified root; ignore coverage added and tracked exceptions; standard created, merged, or skipped (tracked or local, language profile); `AGENTS.md` created or updated; commands that could not be discovered; validation run; uncommitted state.
