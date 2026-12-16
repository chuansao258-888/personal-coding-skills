---
name: cross-review
description: Use when reviewing a plan before implementation or completed work against an approved plan, behaviour contract, engineering standards, or acceptance criteria. Reads the core logic rule by rule, checks architecture, consistency, bugs, drift, test strength, scope, and verification; blocks only on P1 findings, enforces hard round limits and frozen re-review scope, escalates disputes, and produces compact six-field finding contracts plus, when it owns acceptance, a scoped checkpoint commit.
---

# Cross Review

Decide whether a plan is safe to implement, or whether completed work is correct, follows the plan, and is protected by tests. Start from findings; no praise or long summary. If there are none, say so and name the residual risk and remaining manual checks.

Review is read-only. The only allowed mutations are the rule-status promotion on acceptance and the Phase Checkpoint commit below, both only when this review owns acceptance.

**Size it.** Small: check the diff against its ruling and the targeted tests. Medium and Large use everything below, within the round limits.

## Common gates

- **Branch:** start with `git status --short --branch`; review on the task's branch. Never stash, reset, or move unrelated changes.
- **Source of truth:** latest explicit user instruction > approved plan > implementation record > current code > existing tests > general practice.
- **Standards:** read `AGENTS.md` and the applicable standard; route to contracts, glossary, ADRs, and ledger via `DOC-08`. Cite violated rule IDs.
- **Context:** load the plan, the rules it cites, and the diff; load requirements and test evidence on demand. Check the plan's Documentation Contract for missing, duplicated, or conflicting documents and for drift between documents and code.
- **Orchestrated mode:** the review produces findings and per-rule verdicts only; the orchestrator decides acceptance and commits.
- Never push or open a PR unless the user asks.

## Review-loop limits

1. **Max rounds:** Medium 1 review→fix round, Large 2, Plan Review 1 (the planner or orchestrator revises the plan in place; plans never go through `$apply-review-fix`). At the limit with findings still open, stop and return `ESCALATED` with a 3–5 line summary of the disagreement and residual risk; the user or orchestrator chooses `ACCEPT_WITH_WAIVER`, `REJECT`, or manual takeover.
2. **Frozen re-review:** from round 2, only check whether each originally `OPEN` blocking finding meets its closure condition and whether the fix diff adds a new P1. No new findings on unchanged code; no rejection for naming, style, comments, or wording.
3. **Only P1 blocks:** P1 = functional error, data loss or corruption, security or privacy hole, failing test, violated explicit requirement, or broken contract. P2 is fixed only alongside a P1; P2-only gives `ACCEPT_WITH_NOTES`. P3 never blocks or loops.
4. **Mechanical fixes auto-close:** fixes to logic, state machines, concurrency, security, or architecture boundaries need an independent re-review. Fixes a deterministic command proves (added test, lint or type error, doc or link alignment) carry `Verification: Deterministic: <command>` plus its raw passing output and are `AUTO-CLOSED` by the orchestrator or one check.
5. **Disputes escalate:** a finding the fixer judges false, over-engineered (`SIMP-02`), or contrary to the user's latest intent becomes `DISPUTED` with `path:line` evidence; the user or orchestrator decides. Fixer and reviewer never argue it out.
6. **Real blockers only:** Plan Review raises only issues that force material rework (missing decisions, incompatible interfaces, wrong data flow, untestable rules), never hypothetical defenses or style advice.

## Review modes

**Plan Review** (no code yet): can another agent implement this without inventing product or architecture decisions? Check: goals, non-goals, scope, user flow; blocking decisions resolved (an open blocking question is a P1 and `REJECT`); behaviour rules with IDs and a test per rule; testable acceptance IDs; phases with Allowed / Not Allowed / Deferred and verification; Architecture Contract for Large phases; reference decisions when a reference exists; no unapproved endpoints, permissions, migrations, dependencies, or UI scope. Findings name the plan sections to fix; the planner revises in place.

**Implementation Review** (code exists): does it satisfy the approved plan and standards with enough evidence? Fixes stay inside the approved phase; never rewrite documentation to make non-conforming code look compliant.

Keep two axes: **Spec** (user intent, plan, acceptance) and **Standards** (`[Standards/Architecture|Consistency|Simplicity]`). A general preference is a finding only when it breaks an approved rule, local convention, or the phase contract.

## Implementation checklist

**Logic first.** For each behaviour rule or acceptance ID: read the core changed functions, trace the runtime path (thread, surface, data flow, second page, restart, error, navigation), compare with recorded rulings, and give a verdict (as designed / defect with reason). Green tests and screenshots alone do not prove the approach.

### Wrong-approach patterns

This list is the single source; other skills link here.

- ordering applied per page instead of globally; keyset comparators without a unique tiebreak;
- one bad record failing a whole page; a background task disguised as pagination;
- unnormalised cache keys; state reset on mount that defeats a cache; loading shown while local data is ready;
- a change that reverses a recorded ruling; a "fix" that never reproduced the failure;
- shared fixtures edited outside the task; revert residue; dead code that would reintroduce rejected behaviour;
- platform or FFI code in non-platform layers; whole-file shell rewrites; machine-specific paths;
- a checkable rule delivered as text without its hard gate (`FOUND-02`); a parallel implementation of a pattern that has a foundation entry point (`FOUND-01`); a raised baseline or allowlist, a weakened guard, or a bypassed hook without the user's quoted waiver (`FOUND-02`, `FOUND-03`); an unjustified reuse-ignore exemption (`FOUND-04`).

**Scope.** Exact phase scope; no narrowing of the user's capability; no unrequested endpoints, permissions, migrations, abstractions, or UI.

**Architecture and simplicity.** One authority per rule, one owner per state; no cycles, cross-module internals, leaked infrastructure models, pass-through layers, speculative abstractions, hidden errors, or ambiguous fallback; every new variable, gate, retry, or fallback has a current need and a test (`SIMP-02`); cleanup complete; no secrets, debug code, or unrelated churn.

**Contracts across stacks.** API, DTO, event, and database contracts agree across backend, frontend, tests, and docs; flags, budgets, retries, and error paths are wired end to end; logs respect privacy.

**Tests.** Every rule has a test and every new test a rule; tests fail on regression and assert payloads and order, not just calls; boundary, empty, malformed, disabled, and wrong-session cases where relevant; no failing test loosened without a recorded ruling; geometry tests measure rendered content, not containers equal by construction.

**UI.** Headless screenshots of each affected screen at a wide and a narrow width, compared with the approved design (alignment, overlap, duplicate controls; check visibility of kept-alive views); console errors checked.

When asked whether a phase is done, check each criterion against the current code first; accept with evidence when all are met.

## Findings

Write each actionable finding with the six fields of [references/finding-contract.md](references/finding-contract.md). Specify how to close an evidenced finding inside the approved target; never redesign the feature, change product semantics, weaken acceptance, or invent adjacent work. Unapproved adjacent work in the diff is removed, not adopted. If the only plausible fix changes scope, architecture, contracts, dependencies, security posture, or acceptance, recommend `REJECT` and route to `$feature-planner`.

**Re-review:** reuse the original IDs and closure conditions; mark each `CLOSED` or `OPEN` with evidence; accept `AUTO-CLOSED` deterministic fixes whose raw output passes; rule on nothing outside the frozen scope.

## Overall review

```text
Reviewed Target: goal, plan/phase, branch, diff boundary, round N of max
Blocking (P1): IDs and titles, or None
Notes (P2/P3): IDs and titles, or None
Recommendation: ACCEPT | ACCEPT_WITH_NOTES | APPLY-REVIEW-FIX | REJECT | ESCALATED — one-sentence reason
Escalation: 3–5 lines of disagreement and residual risk (ESCALATED only)
Phase Checkpoint: NOT_APPLICABLE | CHECKPOINT_COMMITTED <hash> | CHECKPOINT_BLOCKED <reason>
```

`APPLY-REVIEW-FIX` only for Implementation Review with at least one repair-ready P1; `REJECT` when clarification, root-cause work, or a plan change comes first. If accepted, say what was checked and what remains manual; never claim E2E coverage that was not run.

## Phase checkpoint

**Rule status on acceptance.** When this review owns acceptance, update the accepted rule text and promote those rule changes to `CURRENT` — also when repository policy does not require a commit per phase. In orchestrated mode the orchestrator owns this transition.

Only after an Implementation Review `ACCEPT` or `ACCEPT_WITH_NOTES` (or a user `ACCEPT_WITH_WAIVER`), when repository policy requires a commit per phase and this review owns acceptance (not in orchestrated mode). Require: no open P1; tests, docs, and cleanup complete; accepted rule changes promoted to `CURRENT`; the task branch; reviewed files isolated. Stage explicit paths only, inspect `git diff --cached`, make one focused commit, report the hash, do not push. If isolation fails, report `CHECKPOINT_BLOCKED`; never stash, reset, or bundle unrelated work.

## Handoff

Accepted plan → `$feature-implementer`. Plan findings → the planner revises in place. Implementation P1 findings → `$apply-review-fix` with exact IDs. `DISPUTED` or `ESCALATED` → the user or orchestrator. Module walkthrough after acceptance → `$module-introduction`.
