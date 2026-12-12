# Finding Contract

One block per actionable finding; one or two lines per field.

```text
[F-01][P1][Spec|Standards/<area>] Short title
Location & Evidence: path:line; violated requirement, acceptance ID, or rule ID
Root Cause: one sentence, confirmed, or `Inferred` plus the evidence still needed
Minimal Fix & Boundary: Do: smallest sufficient change. Do Not Touch: adjacent code, contracts, scope
Verification: Logic Re-review | Deterministic: <exact command>
Closure Condition: one or two observable conditions
```

## Severity

- `P1`: functional error, data loss or corruption, security or privacy hole,
  failing test, violated explicit requirement, or broken contract. Only P1
  blocks `ACCEPT` and triggers `APPLY-REVIEW-FIX`.
- `P2`: real defect that does not block. Fixed only alongside a P1 in the same
  round; otherwise listed under `ACCEPT_WITH_NOTES`.
- `P3`: optional note. Never blocks, never enters a fix loop.

Severity measures impact on the approved target, not enhancement value. Ideas
outside the target go under `Future Enhancement`, never as findings.

## Verification

- `Logic Re-review`: business logic, state machines, concurrency, security, or
  architecture boundaries. Only an independent `$cross-review` closes it.
- `Deterministic: <command>`: added test, lint or type error, doc or link
  alignment. The raw passing output of that command proves closure; the
  orchestrator or one check marks it `AUTO-CLOSED`.

## Statuses

Fixer: `READY_FOR_REVIEW | AUTO_CLOSE_CANDIDATE | DISPUTED | BLOCKED | INVALID`.
Reviewer: `OPEN | CLOSED | AUTO-CLOSED`. `DISPUTED` and round-limit leftovers
go to the user or orchestrator (`ESCALATED`).

## Reviewer self-check (internal, not output)

1. Evidence is concrete: `path:line` plus the violated rule; an unconfirmed
   cause is marked `Inferred`.
2. The fix is minimal: no redesign or speculative abstraction (`SIMP-02`).
3. Scope holds: no new feature, API, dependency, or acceptance change. If the
   only fix changes scope, recommend `REJECT` and route to `$feature-planner`.
