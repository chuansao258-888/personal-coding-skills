---
name: feature-planner
description: Use when turning a new, unclear, cross-module, risky, reference-based, or product-facing request into a cross-review-ready implementation plan. Sizes the work first (Small needs no plan, Medium a short ruling, Large a full plan), defines behaviour rules with stable IDs, acceptance IDs, Architecture Contracts, Allowed/Not Allowed/Deferred phase boundaries, tests, and verification, and revises the plan in place after a single Plan Review round.
---

# Feature Planner

Turn a rough request into a plan another agent can implement without inventing product or architecture decisions. Plan only; do not implement unless the user asks.

## Size it first

| Size | Examples | Output |
|---|---|---|
| Small | one-line or behaviour-neutral edit, test aligned to a recorded ruling | No plan. |
| Medium | bounded change inside one module | A short ruling: goal, decision, affected behaviour rule IDs, tests to add, verification. No Architecture Contract template. |
| Large | new module, cross-module, risky, reference-based, product-facing | The full plan below. |

## Common gates

- **Branch:** `git status --short --branch`. Plan, implementation, fix, and re-review share one branch (repository convention, else `feat/<task-slug>`). Switch or create only from a clean worktree; never stash, reset, or carry unrelated changes.
- **Source of truth:** latest explicit user instruction > approved plan > implementation record > current code > reference behaviour > general practice.
- **Intent:** never resolve a concern by dropping, deferring, narrowing, or weakening a requested capability without the user's approval. Keep phase and acceptance IDs stable once review starts.
- **Standards:** read `AGENTS.md` and the applicable engineering standard; route to task-relevant glossary entries, ADRs, knowledge entries, and contracts through `DOC-08`; cite their rule IDs.
- **Hard gates first:** every checkable rule in the plan names its hard gate (tool, rule, failing proof), and the first phase delivers the gates (`FOUND-02`); a plan without them is not ready for review.
- **Orchestrated mode:** the orchestrator owns rulings and acceptance; report decisions and gaps to it.
- Never push or open a PR unless asked. Never quote secret values.

## Clarification gate

Ask before finalizing when any of these is unclear and material: user problem and flow; scope, non-goals, deferred work; acceptance; API, data, migration, retention; auth, privacy, security; async or event contracts; new dependencies or external services; configuration and defaults; how closely to follow a reference; rollback or compatibility.

Return blocking questions with options and a recommendation. Never present `Option A / B`, `TBD`, or an unconfirmed choice as implementation-ready.

## Workflow

1. Understand the goal, user problem, scope, success and failure behaviour.
2. Inspect the current code and its authoritative implementation before naming files.
3. If the work ports or mirrors a reference, load [reference parity](references/reference-parity.md) and build its adaptation matrix.
4. Write the behaviour rules, acceptance IDs, Architecture Contract, and phases.
5. Write or update the plan and implementation record (status line, rules in the owning contract and linked from the plan, dated decision log: `DOC-02`–`DOC-05`, and the Documentation Contract below for Large plans).
6. Product-facing or acceptance-judged project (`DOC-07`): if `docs/prd.md` is missing, write it first from the [product delivery templates](../agent-guidelines-init/references/product-delivery-docs.md); the plan links PRD IDs and maps each acceptance ID to a requirement.

## Documentation Architecture Gate

Before finalizing a plan, apply the repository's documentation mode (Lite, Standard, Full) and the [documentation standard](../agent-guidelines-init/references/documentation-standard.md). Skip the gate only when documentation is not required by the project mode or the task. If required documentation is missing, plan its creation instead of skipping the gate. A Standard project without `docs/README.md` may locate the relevant contracts through the existing README, the directory structure, and file search; it does not have to build a full documentation system:

- Read the documentation index and the relevant contracts; do not load unrelated documents or the archive.
- Identify the authoritative home of every new or changed requirement, rule, and interface.
- Reuse an existing contract before creating a new one.
- Create a dedicated contract for a new independent module when the project mode requires it.
- Assess splitting by responsibility, cohesion, and context-loading cost; treat about 600 lines as a review signal, not a hard limit.
- Preserve existing rule IDs; new IDs keep the type prefix and add a module infix.
- Choose the documentation operation by task type; the standard maps task types to operations.
- Include documentation changes, index updates, and test traceability in the plan.
- Keep permanent contracts separate from temporary implementation plans.
- Mark new rules as `PLANNED`. For changes to existing rules, preserve `CURRENT` and record the proposed change through the `Pending change` link.

## Documentation Contract (Large only)

| Document | Action | Owned IDs | Reason |
|---|---|---|---|
| `docs/prd.md` | UPDATE | `FR-MEM-001` | New requirement |
| `docs/architecture/modules/memory.md` | CREATE | `MOD-MEM-001` | New module |
| `docs/architecture/modules/runtime.md` | UPDATE | `MOD-RT-003` | Integration |
| `docs/tech-spec.md` | UPDATE | — | Architecture |
| `docs/README.md` | UPDATE | — | Module routing |
| `docs/test-report.md` | UPDATE AFTER TEST | `TC-MEM-001` | Evidence |

The reviewer checks this table for completeness; the implementer applies it in the same phase as the code.

## Large plan contents

Include each item that applies; omit the rest.

- **Summary and decisions:** goals, non-goals, user flow, dated decision ledger, assumptions.
- **Current findings:** what the code does today; glossary and ADR impact.
- **Behaviour contract** per touched module: owners, files, layout within the repository's layering rules; numbered MUST rules with stable IDs; the test that proves each rule. A rule without a test, or a test without a rule, is a gap.
- **Acceptance IDs** (`AC-001`) for success, failure, boundary, permission, privacy, persistence, API, and UI behaviour.
- **Production gates:** API and compatibility; configuration names, defaults, secret boundaries; migration, backfill, rollback; what must never be logged; release flags; observability.
- **Background work and performance:** event- or user-triggered refresh, stop when idle; measurements, the baseline before the change, per-rule status (planned / implemented / verified-live).
- **Simplicity:** patterns to reuse, abstractions to avoid. No new variable, gate, threshold, retry, fallback, or compatibility branch without a current requirement, a real consumer, and verification (`SIMP-02`).
- **Architecture Contract** (below) for every non-trivial phase.
- **Phases**, test strategy, Definition of Done, risks, rollback.
- **Open Questions:** `None`, or only items marked non-blocking with the reason.

## Architecture Contract (Large only)

```text
Business capability and owning module
Behaviour owner and state owner; authoritative rule location
Dependency direction; allowed new edges; forbidden edges and internal surfaces
Public API and data-model impact
Transaction, concurrency, idempotency boundary
Empty / rejection / failure / timeout / fallback semantics
Patterns to reuse; new abstractions and their present justification
Foundation entry points used or introduced (FOUND-01); the hard gate for each checkable rule, scheduled first (FOUND-02)
Change-locality boundary; cleanup of superseded code, config, tests, docs
Verification evidence required
```

Size and dependency counts are investigation signals, not acceptance gates, unless the repository has an approved measured limit.

## Phases

Each phase: stable ID, goal, Allowed / Not Allowed / Deferred, prerequisites, Architecture Contract and rule IDs, likely files, acceptance IDs mapped to deliverables, named tests, verification commands, cleanup, manual checks. Prefer narrow vertical slices over "all backend, then all frontend"; do not mix broad refactoring with feature delivery.

The implementation record tracks: phase status, review references, conformance evidence by rule ID, finding ledger (`OPEN | READY_FOR_REVIEW | AUTO_CLOSE_CANDIDATE | AUTO-CLOSED | CLOSED | DISPUTED | BLOCKED`), files, tests, commands and results, manual checks actually done, deferred items.

## Handoff

- Large or risky plans go to `$cross-review` (read-only Plan Review, at most 1 round). Revise the plan in place for its P1 findings; plans never go through `$apply-review-fix`. A finding still disputed after that round is `ESCALATED` to the user or orchestrator. `REJECT` → resolve the decisions first.
- `$feature-implementer` starts once blocking questions are resolved and the review says `ACCEPT` or `ACCEPT_WITH_NOTES` (or the user waived it). Medium rulings go straight to implementation.
- Material scope, boundary, or acceptance changes after review need a new user decision.
- Record durable, verified project facts or pitfalls in the `AGENTS.md` knowledge ledger.
