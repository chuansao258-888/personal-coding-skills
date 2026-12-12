---
name: apply-review-fix
description: Use when applying P1 findings from an implementation review, or an orchestrator's fix round. Stays on the reviewed task branch, consumes six-field Finding IDs within their boundaries, makes only the minimal change, disputes false or over-engineered findings instead of arguing, and returns READY_FOR_REVIEW, AUTO_CLOSE_CANDIDATE, DISPUTED, or BLOCKED within the hard round limit.
---

# Apply Review Fix

Close each selected finding with the smallest correct change. Fix the reviewed issue, not the surrounding codebase; never redefine or self-close a finding.

## Common gates

- **Branch:** `git status --short --branch`; stay on the reviewed task branch. Never stash, reset, or carry unrelated changes.
- **Source of truth:** latest user instruction > approved plan > implementation record > current code.
- **Intent:** never "fix" a finding by weakening the requirement.
- **Context and documents:** load the relevant contract through `DOC-08`; keep affected documentation and test evidence aligned with the fix under `DOC-01`; never weaken an approved contract to justify the code.
- **Orchestrated mode:** the dispatch is the contract; report gaps to the orchestrator; commit only if told.
- Never push or open a PR unless asked. Never quote secrets.

## Review-loop limits

1. **Max rounds:** Medium 1 review→fix round, Large 2, Plan Review 1 (the planner or orchestrator revises the plan in place; plans never go through `$apply-review-fix`). At the limit with findings still open, stop and return `ESCALATED` with a 3–5 line summary of the disagreement and residual risk; the user or orchestrator chooses `ACCEPT_WITH_WAIVER`, `REJECT`, or manual takeover.
2. **Frozen re-review:** from round 2, only check whether each originally `OPEN` blocking finding meets its closure condition and whether the fix diff adds a new P1. No new findings on unchanged code; no rejection for naming, style, comments, or wording.
3. **Only P1 blocks:** P1 = functional error, data loss or corruption, security or privacy hole, failing test, violated explicit requirement, or broken contract. P2 is fixed only alongside a P1; P2-only gives `ACCEPT_WITH_NOTES`. P3 never blocks or loops.
4. **Mechanical fixes auto-close:** fixes to logic, state machines, concurrency, security, or architecture boundaries need an independent re-review. Fixes a deterministic command proves (added test, lint or type error, doc or link alignment) carry `Verification: Deterministic: <command>` plus its raw passing output and are `AUTO-CLOSED` by the orchestrator or one check.
5. **Disputes escalate:** a finding the fixer judges false, over-engineered (`SIMP-02`), or contrary to the user's latest intent becomes `DISPUTED` with `path:line` evidence; the user or orchestrator decides. Fixer and reviewer never argue it out.
6. **Real blockers only:** Plan Review raises only issues that force material rework (missing decisions, incompatible interfaces, wrong data flow, untestable rules), never hypothetical defenses or style advice.

## Intake

Take findings in the review's order. Repair P1s; fix a P2 only alongside a P1 in the same round; skip P3. Plan findings are not yours: the planner revises the plan. Never implement `Future Enhancement` items.

## Fix

1. Read only the cited code and nearby tests.
2. For non-obvious runtime bugs: reproduce, state 2–4 falsifiable hypotheses, instrument only to test them, remove temporary logs.
3. Write or update the regression test so it fails without the fix.
4. Apply the minimal fix inside `Do`; never touch `Do Not Touch`.
5. Run the finding's `Verification`. A single-task fix then runs the full test set of every touched package; an orchestrated parallel-batch fix runs only the finding's verification and the failed targets named in the dispatch. Quote raw summary lines.
6. Audit the diff: boundary, cleanup, secrets, debug code.

If the minimal fix would change ownership, dependency direction, public API, or the failure model, stop and return `BLOCKED` to `$feature-planner`. Never loosen assertions or edit shared fixtures to pass.

## Report

Per finding ID, one status:

- `READY_FOR_REVIEW`: logic fix done; evidence listed.
- `AUTO_CLOSE_CANDIDATE`: deterministic fix; exact command and raw passing output.
- `DISPUTED`: false, over-engineered, or contrary to the user's latest intent; `path:line` evidence.
- `BLOCKED`: needs a decision or plan change; state it.

Add files changed, commands run with results, and residual risk. Never claim `CLOSED` and never commit before closure. Hand off to `$cross-review` or the orchestrator with the original IDs.
