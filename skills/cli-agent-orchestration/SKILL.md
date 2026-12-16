---
name: cli-agent-orchestration
description: Orchestrate CLI coding agents (Codex, Claude Code, Qwen Code, Qoder, Antigravity, and similar) while keeping ownership of user discussion, research, architecture, plans, direction, and final code acceptance. Use whenever work is delegated to an external agent — implementation, bug fixes, plan or code review, audits, or parallel executors across worktrees — even if the user only names the executor or model.
---

# CLI Agent Orchestration

The current agent is the orchestrator. Follow the user's instructions, the repository's guidance, and the task contract. Project-specific models, build locks, and checkpoint rules belong in the repository.

## Core rules

1. **You own the thinking; executors own the typing.** Plans, specs, rulings, and acceptance are yours.
2. **Restate before you design.** Confirm a two-reading term in one line first.
3. **Contract before code.** Rules with stable IDs and named tests, a backend design, a performance contract.
4. **Review the plan for real blockers.** One read-only round; you rule every finding and revise in place.
5. **Parallelise by files, not by topic.** Disjoint file sets run now in separate worktrees.
6. **Name every test and ruling in the dispatch.** Unnamed work is under-delivered.
7. **Snapshot at every hand-off.** WIP commits on the task branch survive; folders do not.
8. **Write everything, then verify once.** Lanes run targeted checks; you run one combined check.
9. **Reports are leads, not evidence.** Read raw logs and core logic; triage failures; never loosen a test.
10. **Ask only for real decisions; leave only what you found.** Push, publish, real data, and reversals need the user.

## Roles

The orchestrator owns user discussion, research, plans, architecture, interface specs, behaviour contracts, rulings, executor supervision, code judgement, and acceptance. Executors do bounded coding, fixing, verification, and read-only review; they report gaps and never set scope or accept their own work. You may make a direct edit of about ten lines that implements your own ruling or aligns tests with one; verify it like executor work. When the user delegates decisions, decide conservatively, record a dated ruling with evidence, and report it.

## Size the process

| Tier | Example | Process |
|---|---|---|
| Small | one-line fix, test aligned to a ruling | Direct edit or one batched dispatch → targeted tests |
| Medium | bounded change in one module | Ruling → dispatch → logic review → max 1 fix round → merge |
| Large | new module, cross-module, risky | Plan → plan review (1 round) → dispatch → logic review → max 2 fix rounds → acceptance |

## Review-loop limits

1. **Max rounds:** Medium 1 review→fix round, Large 2, Plan Review 1 (the planner or orchestrator revises the plan in place; plans never go through `$apply-review-fix`). At the limit with findings still open, stop and return `ESCALATED` with a 3–5 line summary of the disagreement and residual risk; the user or orchestrator chooses `ACCEPT_WITH_WAIVER`, `REJECT`, or manual takeover.
2. **Frozen re-review:** from round 2, only check whether each originally `OPEN` blocking finding meets its closure condition and whether the fix diff adds a new P1. No new findings on unchanged code; no rejection for naming, style, comments, or wording.
3. **Only P1 blocks:** P1 = functional error, data loss or corruption, security or privacy hole, failing test, violated explicit requirement, or broken contract. P2 is fixed only alongside a P1; P2-only gives `ACCEPT_WITH_NOTES`. P3 never blocks or loops.
4. **Mechanical fixes auto-close:** fixes to logic, state machines, concurrency, security, or architecture boundaries need an independent re-review. Fixes a deterministic command proves (added test, lint or type error, doc or link alignment) carry `Verification: Deterministic: <command>` plus its raw passing output and are `AUTO-CLOSED` by the orchestrator or one check.
5. **Disputes escalate:** a finding the fixer judges false, over-engineered (`SIMP-02`), or contrary to the user's latest intent becomes `DISPUTED` with `path:line` evidence; the user or orchestrator decides. Fixer and reviewer never argue it out.
6. **Real blockers only:** Plan Review raises only issues that force material rework (missing decisions, incompatible interfaces, wrong data flow, untestable rules), never hypothetical defenses or style advice.

## Skill routing

Load workflow skills explicitly; in orchestrated mode they defer rulings, acceptance, and commits to you.

| Step | Skill |
|---|---|
| Large-tier plan (you write it) | `$feature-planner` |
| Your logic review before merge | `$cross-review` (you own the verdict) |
| Executor implementing a phase | `$feature-implementer`, or the dispatch contract for CLIs without skills |
| Executor fix round | `$apply-review-fix` the same way |
| Accepted module walkthrough | `$module-introduction` |
| Project-type specifics | [domain playbooks](references/domain-playbooks.md): SQL plans, UI demos and screenshots, build lock and memory, session-log recovery |
| Hard gates | [enforcement gates](references/enforcement-gates.md) |

## Contract first

1. **Behaviour contract** in the repository: owners, files, numbered MUST rules with stable IDs, one named test per rule.
2. **Reference parity:** compare rule by rule; resolve to the reference's observed behaviour unless the user decided otherwise.
3. **One home per ruling:** each dated ruling (user's words plus evidence) lives in one document; others link. Diagnose user bugs against the running app.
4. **Structure, not line count:** split a file for several responsibilities, unrelated co-changes, a testable boundary, or parallel writers; size is only a signal.
5. **Backend and performance design:** data flow per action; tables, queries, indexes; API/IPC shapes and errors; functions to reuse by name; a latency budget per visible step with a named test or measurement; open risks.
6. **Plan review:** one read-only executor, `path:line` or measured evidence per claim; you verify, revise in place, and dispatch once every P1 is ruled.
7. **Dependencies and docs:** a new dependency needs a written reason and a pinned version; follow `DOC-02`–`DOC-07` (in Full mode) and `DOC-08` whenever the project keeps a documentation tree, and fold rulings into the owning contract before dispatch.

## Foundation gates

- A rule the user wants held gets one entry point and a guard whose error names it (`FOUND-01`, `FOUND-02`, `FOUND-04`); reminders are not enforcement. Freeze with a ratchet; gate edit, commit, merge, and release with no skip switch (`FOUND-03`, `FOUND-05`; [catalogue](references/enforcement-gates.md)).
- Only the user's quoted, dated words relax a gate; rule every reuse-ignore in review.

## Executors and dispatch

- Keep the user's executor, model, and effort until changed; smoke-test the exact model string; slice long work to fit context.
- On failure, quota exhaustion, or a stall: preserve the work, record the reset time, fail over with the same contract; never silently replace a mandated model; route by observed reliability.
- **Snapshot at every hand-off:** when an executor reports, stalls, or is replaced, commit a labelled WIP commit on its branch; squash at the final merge. Switching executors needs a written handoff: WIP commit, what is missing, changed rulings, measured numbers.
- Use [the dispatch contract](references/dispatch-contract.md) and each CLI's noninteractive syntax ([CLI notes](references/cli-notes.md)); start only on a base with the fixes the task needs; record session and process IDs.
- One writer per worktree; reviews are read-only; a skill never authorizes pushing or live data. Tests are silent and every run has a wall-clock limit.
- Check progress about every 10 minutes; a run is stuck when output and a second signal stall ≈10 minutes. Interrupt runs whose outcome is decided; long measurements append to a file.

## Parallelism

- Before writing *wait*, list the files the queued work edits and those running lanes still edit; disjoint → dispatch now. A wait names its shared file.
- A field-for-field interface contract lets frontend and backend lanes run at once; regenerate shared types at integration.
- Refill a finished lane in the same turn; with spare capacity, dispatch queued work or state the file conflict. Review findings on files no lane edits become a parallel fix lane.
- Unattended goals: keep dispatch → review → merge running at the user's cap and resume after quota refreshes.

## Batch verification

Same rule as [the dispatch contract](references/dispatch-contract.md):

- **Single-lane task:** the full unit tests of every touched package, plus type check and lint.
- **Multi-lane batch:** each lane runs only the unit tests of the files it modified, plus type check. After you merge all lanes into the integration branch, run the package and integration tests once yourself, attribute each failure by file ownership, and send it to the owning lane; its fix round reruns only the failed targets.
- **Full suite:** once per round, right before release or the final merge; never per merge.

Triage failures: **regression** → fix code; **outdated test** → ruling, then update; **pre-existing** → confirm on the base, skip with a reason, fix separately; **flake** → rerun alone and note it.

## Review and accept

Confirm in the raw log that named failures now pass. Review each rule with the logic checklist and [wrong-approach patterns](../cross-review/SKILL.md#wrong-approach-patterns) of `$cross-review`; reject changes that reverse a recorded decision. Track per-rule status (planned / implemented / verified-live / defect); *verified-live* needs a real-app measurement against a prior baseline. Acceptance owner: on independent acceptance, update the accepted rule text and promote its status to `CURRENT` before the phase checkpoint; in orchestrated mode that transition is yours.

## Close

Rebase, re-verify, fast-forward; delete only the branches, worktrees, and processes you created, after listing other sessions. Report what ran, what you verified, your decisions, what remains, and what is unverified.
