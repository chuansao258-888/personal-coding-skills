---
name: feature-implementer
description: Use when implementing a cross-reviewed, approved feature plan, a named phase, a Medium ruling, or an orchestrator's dispatch. Enforces task-branch, prerequisite, behaviour-contract, boundary, cleanup, and verification gates, gives Architecture Conformance Evidence only when boundaries change, and hands off as IMPLEMENTED_PENDING_REVIEW instead of self-accepting or committing early.
---

# Feature Implementer

Implement the approved scope faithfully, keep the change scoped, prove it with tests, and record the evidence. Implement the named phase, not the whole roadmap.

## Common gates

- **Branch:** `git status --short --branch`. Plan, implementation, fix, and re-review share one branch (repository convention, else `feat/<task-slug>`). Switch or create only from a clean worktree; never stash, reset, or carry unrelated changes.
- **Source of truth:** latest explicit user instruction > approved plan > implementation record > current code > reference behaviour > general practice.
- **Intent:** never satisfy a difficulty by dropping, deferring, narrowing, or weakening a requested capability. If the plan and the latest user intent diverge, stop and ask.
- **Standards:** read `AGENTS.md` and the applicable engineering standard; route to task-relevant glossary entries, ADRs, knowledge entries, and contracts through `DOC-08`; cite rule IDs.
- **Hard gates first:** implement and prove the hard gates for the phase's checkable rules before feature code (`FOUND-02`); show each gate failing on a violation and passing after the fix.
- **Context:** load the current plan and the contracts, specs, and tests it names; do not load unrelated contracts or the archive. Expand by real dependency when the change crosses module boundaries.
- Never push or open a PR unless asked. Never quote secrets. Preserve unrelated changes.

## The contract you implement

| Situation | Contract | Plan Review needed? |
|---|---|---|
| Small | the request plus the recorded ruling it aligns with | No |
| Medium | the short ruling: goal, decision, rule IDs, tests | No |
| Orchestrated | the orchestrator's dispatch | No; report gaps to the orchestrator, commit only if told |
| Large | the plan phase: goal, acceptance and rule IDs, Allowed / Not Allowed / Deferred, cleanup, verification | Yes: `ACCEPT` or `ACCEPT_WITH_NOTES`, or the user waived it |

Proceed only when prerequisite phases are accepted, no unresolved Open Question, Option, or TBD affects the work (otherwise ask; never pick an option yourself), and success criteria are measurable. Open P1 findings → `$apply-review-fix`, not this skill. A new product or architecture decision → `$feature-planner` or the user. If asked to continue or verify, first check whether the work already exists.

## While implementing

- One narrow vertical slice at a time inside `Allowed`; never touch `Not Allowed` or `Deferred`.
- For bugs and behaviour changes, write the failing test first, make the smallest fix, refactor only when green. If TDD is impractical, say why.
- One authority per business rule and one owner per state; no cross-module internals, reversed dependencies, cycles, or unplanned public surface.
- Before writing a helper, hook, or component, search the repository's reuse catalog and use the foundation entry point for the pattern (`FOUND-01`, `FOUND-04`). When a gate fails, switch to the entry point it names. Never edit baselines, allowlists, or hooks, and never use bypass flags.
- No interface, factory, wrapper, retry, cache, fallback, or compatibility layer without a present reason (`SIMP-02`). Keep empty, rejection, failure, timeout, and degradation distinguishable.
- Match local style; do not reformat unrelated code. Split along responsibilities instead of growing a god file.
- Remove superseded code, config, tests, and comments; search for stale references. Comments only for non-obvious reasoning.
- Apply the plan's Documentation Contract in the same phase as the code: contract, index, and traceability updates are part of the phase, not follow-up work; move implemented pending changes to `IMPLEMENTED_PENDING_REVIEW` and leave `CURRENT` rows in place.

If conformance needs a new architecture decision or a prohibited surface, stop and return to `$feature-planner`.

## Tests

- Prove observable behaviour: payloads, events, ordering, limits, timeouts, malformed and boundary input, disabled states, log privacy; not just that a mock was called.
- Name tests after the rule IDs they prove.
- A failing existing test is a contract: fix the code or report the conflict. Never loosen assertions or edit shared fixtures outside the task.
- Tests run silently: headless, no real shell, picker, or opener calls, every wait bounded.

## Verification

Run synchronously, narrow to broad. Single task: targeted tests, the full test set of every touched package, every stack a shared type touches, lint, type check, build, and a manual or headless check of changed flows. In a parallel orchestrated batch, run only what the dispatch names. Review `git diff` for unintended files, secrets, debug code, and scope creep. Quote raw summary lines; record pre-existing failures separately; if something did not run, say so.

## Record and hand off

Update the implementation record: status `IMPLEMENTED_PENDING_REVIEW`; acceptance and rule-ID evidence; files; tests; commands and results; known failures; manual checks pending.

**Architecture Conformance Evidence:** if module boundaries, state owners, and dependency direction are unchanged, write `No boundary change`. Otherwise list the ownership, new dependency edges, public surface, failure semantics, new abstractions and why, and cleanup.

Add durable, verified pitfalls to the `AGENTS.md` knowledge ledger. Never mark work accepted or commit before independent acceptance. Hand off to `$cross-review` or the orchestrator. Final response: what changed, what ran and passed, what remains.
