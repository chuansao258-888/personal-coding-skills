# Repository Guidelines

<!--
Generation source for `$agent-guidelines-init`. Copy only the sections the
selected mode needs, replace every <PLACEHOLDER> from repository evidence, and
delete these comments. Sections marked [Standard+] are omitted in Lite mode;
sections marked [Full] are used only in Full mode.
-->

## Project Context

<PROJECT_PURPOSE_AND_STATUS>

Read before planning or editing: <MUST_READ_DOCS>. Load task-relevant contracts, glossary entries, and ADRs through the documentation index (`DOC-08`).

[Standard+] Read `ENGINEERING_STANDARDS.md` before non-trivial planning,
implementation, review, or repair. Plans cite its stable rule IDs in an
Architecture Contract; implementations give Architecture Conformance Evidence;
reviews cite violated rule IDs. The standard is <TRACKED_OR_LOCAL>.

## Project Structure

- `<DIR>/`: <ROLE> (source, tests, docs, schemas, examples, assets).
- Generated outputs, scratch files, caches, and private notes live in ignored
  folders such as `tmp/`, `scratch/`, `artifacts/`, or `outputs/`.

## Build, Test, and Local Checks

```text
<EXACT_COMMANDS_FROM_PROJECT_FILES>
```

Commands that could not be discovered: <NONE_OR_LIST>.

## Red Lines

- Never commit secrets, tokens, real connection values, user data, provider
  payloads, or machine-specific paths.
- Inspect `git status --short --branch` first; preserve unrelated changes.
- Never push or open a PR unless the user asks.
- [Standard+] Checkable rules are enforced by hard gates (`FOUND-02`): run
  `<GATE_COMMAND>` before handoff; never bypass hooks, raise baselines, or
  weaken a gate without the user's dated words.

## Context Loading Protocol [Standard+]

Load the fewest documents that are sufficient for the task.

- **L0 entry:** this file — routing, red lines, structure.
- **L1 standard and index:** `ENGINEERING_STANDARDS.md` and `docs/README.md` — shared rules, document ownership, routing.
- **L2 task contracts:** only the requirements, module contracts, and interface specs this task touches.
- **L3 execution material:** the current plan, the changed source, its tests, and runtime evidence.
- **Archive:** not loaded unless historical evidence is required.

Route through the documentation index instead of reading the whole tree, and
expand the reading set only by real dependency. The repository's documentation
standard defines the protocol, the index format, and the size guidance.

## Project Knowledge & Pitfalls [Standard+]

| ID | Area | Verified knowledge or pitfall | Required action | Evidence |
|---|---|---|---|---|
| PK-001 | <AREA> | <FACT> | <ACTION> | <PATH_OR_COMMAND> |

Read at task start. Record only durable, verified facts and recurring traps
with stable IDs; update an entry when facts change. No secrets, raw logs,
speculation, transient failures, or feature history.

## Development Workflow [Standard+]

```text
Plan -> Plan Review (1 round, planner revises in place)
     -> Implement -> Cross Review -> Apply Review Fix (P1 only) -> Re-review
     -> Knowledge/Docs -> Checkpoint Commit -> Next Phase
```

- Small: no plan. Medium: a short ruling plus affected rule IDs; at most 1
  review→fix round. Large: full plan; at most 2 review→fix rounds.
- Only P1 blocks acceptance; P2-only gives `ACCEPT_WITH_NOTES`; P3 never
  blocks. Re-review checks only open findings and the fix diff. Deterministic
  fixes may be `AUTO-CLOSED`. Disputes and leftovers at the round limit are
  `ESCALATED` to the user.
- `$apply-review-fix` reports `READY_FOR_REVIEW` but cannot self-close;
  `$feature-implementer` reports `IMPLEMENTED_PENDING_REVIEW` and cannot
  self-accept.
- Do not start implementation while the plan has unresolved blocking Open
  Questions, Options, or TBDs.
- Every added variable, gate, threshold, retry, fallback, or compatibility
  branch needs a current need, a real consumer, and focused verification
  (`SIMP-02`).

## Branch And Phase Checkpoint Policy [Standard+]

- One `feat/<task-slug>` branch for a task's planning, implementation, fix,
  and re-review; create or switch only from a clean worktree.
- <COMMIT_PER_PHASE_POLICY>: after an accepted review, stage explicit reviewed
  paths, inspect the staged diff, make one focused commit, report its hash.
  If the worktree cannot be isolated, report `CHECKPOINT_BLOCKED`; never stash,
  reset, or broad-stage.

## Skill Routing [Standard+]

- `$feature-planner`: unclear, risky, cross-module, or product-facing work.
- `$cross-review`: plan review and implementation acceptance.
- `$apply-review-fix`: repair P1 finding IDs within their boundary.
- `$feature-implementer`: implement an accepted phase.
- `$module-introduction`: module walkthroughs after acceptance.
- `$agent-guidelines-init`: refresh this file and the standard.

Skip steps that do not apply and use the smallest matching skill.

## Documentation Rules [Standard+]

- Update architecture, schema, pipeline, agent-behavior, evaluation, or
  workflow docs in the same phase as the change (`DOC-01`).
- <LANGUAGE_PAIRING_RULE, e.g. `README.md` + `README.zh-CN.md` updated
  together; `AGENTS.md` exempt>.
- [Full] Follow `DOC-02`–`DOC-06`: layout <DOCS_LAYOUT>, one home per rule,
  status lines, archive instead of delete.
- [Full] Product-facing: keep `docs/prd.md`, `docs/tech-spec.md`, and
  `docs/test-report.md` traceable (`DOC-07`).
- [Standard+] Route through the documentation index and load only the
  documents a task needs (`DOC-08`); keep the archive out of the default
  reading set.

## Gitignore & Local Files

Local AI-coding files (`.agents/`, `.claude/`, `.codex/`, `AGENTS.md`, ...)
are ignored. Tracked exceptions: <NONE_OR_LIST>. Add an ignore rule as soon as
a new local-only file appears.
