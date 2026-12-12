# Documentation Standard

Load on demand (see `SKILL.md`). Sections 1–8 apply to Full mode; sections
9–13 apply whenever a project keeps a documentation tree or module contracts
(Standard and Full).

Practical companion to rules `DOC-01`–`DOC-08` in `ENGINEERING_STANDARDS.md`.
Use it when initializing a repository's documentation, writing a plan or
contract, or cleaning up a documentation tree. For the PRD, Tech Spec, and
Test Report of a product-facing project (`DOC-07`), use the
[product delivery documents](product-delivery-docs.md) templates.

Mode applicability:

| Rule or section | Lite | Standard | Full |
|---|---|---|---|
| `DOC-01` documentation paired with behaviour | on demand | yes | yes |
| `DOC-02`–`DOC-07` documentation system | — | — | yes |
| `DOC-08` progressive context loading | with a documentation tree | with a documentation tree | yes |
| Module documentation index | optional | on demand | yes |
| Documentation Contract in a plan | on demand | Large plans | Large plans |
| PRD / Tech Spec / Test Report | — | on demand | product delivery |

## 1. Layout

```text
docs/
  README.md                 index and routing table (§10)
  prd.md                    product requirements (DOC-07); split into prd/ when it grows
  tech-spec.md              technical entry point: architecture, stack, ADRs, index
  test-report.md            test summary and traceability matrix; detail in test-report/
  plans/                    one plan per feature or phase (temporary)
    README.md               index with status per plan
  architecture/             current truth (permanent)
    README.md               index
    code-layout.md          file-level layout and structure rules
    data-model.md           optional; schema and synchronisation
    security.md             optional; threat model (TH-)
    modules/<module>.md     module contracts: rules, structure, tests
      README.md             index
  decisions/                optional dated decision records
  test-report/              per-suite detail, created on demand
  archive/
    README.md               index: date, document, reason, successor
specs/                      interface specs (wire, IPC, file formats)
```

Create sub-directories on demand; do not generate empty ones at initialization.

Adapt names to the repository, but keep one index per folder and keep run
logs, scratch notes, transcripts, and evidence dumps outside `docs/` (for
example in an ignored local folder).

## 2. Document types

| Type | Holds | Lifetime | Owns rules? |
|---|---|---|---|
| PRD | problem evidence, goals and metrics, roles, FR/NFR/SR/UR requirements, non-goals | permanent, kept current | Yes — requirement and metric IDs |
| Tech Spec | architecture, components, data model, interfaces, threat model, ADRs | permanent, kept current | Yes — ADR, API, and threat IDs |
| Test Report | measured results per commit, traceability matrix, defects, sign-off | permanent, re-run per release | Yes — test-case and defect IDs |
| Plan | goal, scope, phases, Architecture Contract, open questions, decision log | until DONE, then archived | No — links to contract rule IDs |
| Module contract | numbered MUST rules, structure, reference comparison, tests per rule | permanent | Yes |
| Interface spec | commands, payloads, errors, versions | permanent | Yes (interface rules) |
| Decision record | one decision with context, options, choice | permanent | Points to the rule it created |
| Guide / runbook | how to do a task | permanent, kept current | No |
| Archive entry | moved document + index row | permanent | No |

## 3. Status line

First line under the title of every plan and contract:

```text
Status: IMPLEMENTED (commit 1a2b3c4, 2026-12-05) — verified-live pending: <what>.
```

Allowed states: `PLANNED`, `IN REVIEW`, `IMPLEMENTED (commit)`,
`VERIFIED-LIVE (evidence)`, `DONE`, `CANCELLED (reason)`, `ARCHIVED (where)`.

## 4. Rule table (module contract)

```markdown
| Rule ID | MUST | Test | Status | Pending change |
|---|---|---|---|---|
| `MOD-B03` | Reads use the read pool; never wait on the writer. | `mod_b03_read_not_blocked_by_writer` | CURRENT | — |
| `MOD-B07` | Thumbnail links are persisted for 24 h. | `mod_b07_link_ttl` | CURRENT | `plans/thumb-link.md` |
| `MOD-B09` | An interrupted index rebuild resumes from the last batch. | `mod_b09_resume` | PLANNED | `plans/resume.md` |
```

A rule without a test, or a test without a rule, is a finding.

Rule status keeps a shipped module from being marked as a whole, and keeps a
pending change from looking like a void rule:

- `CURRENT` — implemented and accepted; it keeps applying.
- `PLANNED` — a new rule that does not exist yet.
- `IMPLEMENTED_PENDING_REVIEW` — implemented and still awaiting independent
  acceptance.

A change to an existing rule never flips its row to `PLANNED`. The row stays
`CURRENT` and the proposal is recorded in `Pending change` as a link to the
plan, so a reader never concludes that a shipped rule stopped applying and one
rule ID never carries two authorities (`DOC-02`).

Plan Review records the pending change. Implementation moves it to
`IMPLEMENTED_PENDING_REVIEW`. On independent acceptance, the acceptance owner
updates the accepted rule text and promotes its status to `CURRENT` before the
phase checkpoint; in orchestrated mode the orchestrator owns this transition. A
cancelled plan removes the pending change and leaves `CURRENT` rules untouched.

## 5. Ruling entry (decision log or contract change note)

```markdown
- **MOD-B03 changed (2026-12-05, user: 「…」)**: <new rule in one sentence>.
  Evidence: `path/to/file.rs:120`, measurement 52 ms on 20k rows.
  Supersedes: MOD-B03 of 2026-11-20.
```

Record the user's own words when the user decided; record the evidence when
the orchestrator decided. Put the ruling in the owning contract; the plan's
decision log links to it.

## 6. Plan skeleton

```markdown
# <ID> — <feature>
Status: PLANNED (2026-12-05)

## 1. Goal and scope
## 2. Rules (links to contract rule IDs; new rules are written in the contract)
## 3. Architecture Contract (files, layering, size caps)
## 4. Documentation Contract (documents, action, owned IDs, reason)
## 5. Phases and verification
## 6. Deferred
## 7. Open questions
## 8. Decision log (dated; links only)
```

## 7. Archive index row

```markdown
| 2026-12-05 | plans/old-feature.md | DONE (merged 1a2b3c4) | architecture/modules/feature.md |
```

## 8. Cleanup checklist (milestone or release)

1. Inventory every document: ACTIVE, DONE, SUPERSEDED, or STALE (contradicts
   the code — name the contradiction).
2. Archive DONE and SUPERSEDED documents with index rows; repoint links.
3. Fold rulings scattered in plans and review notes into their owning
   contracts; leave links behind.
4. Fix drift between contracts, the code layout, and the code.
5. Update the agent guide (`AGENTS.md` or equivalent) and every language
   version of the README.
6. Check that every relative link and path resolves.

## 9. Document ownership

| Content | Authoritative home |
|---|---|
| Product requirement, goal, metric | `docs/prd.md`, or `docs/prd/<subject>.md` |
| Global architecture, stack, decision | `docs/tech-spec.md` |
| Module behaviour, structure, tests | `docs/architecture/modules/<module>.md` |
| Wire or IPC contract | `specs/` |
| Threat and control | `docs/architecture/security.md` or the Tech Spec |
| Measured result, defect | `docs/test-report.md`, or `docs/test-report/<suite>.md` |
| Temporary phase plan | `docs/plans/<feature>.md` |

`docs/tech-spec.md` is the entry point for technical documentation: it carries
the global view and links to the documents that own the details. Never keep a
second module design document, for example both `docs/tech-spec/<module>.md`
and `docs/architecture/modules/<module>.md`. One of them owns the rules and
the others only link (`DOC-02`).

## 10. Index as a routing table

An index is a routing table for readers and agents, not a link list.

```markdown
## Module Routing

| Module | Source scope | Contract | Dependencies |
|---|---|---|---|
| Auth | `src/auth/**` | `architecture/modules/auth.md` | Session |
| Billing | `src/billing/**` | `architecture/modules/billing.md` | Auth |

## Global Constraints

- Security: `architecture/security.md`
- Data model: `architecture/data-model.md`
- Code layout: `architecture/code-layout.md`

## Active Work

- `plans/README.md`

## Historical Documents

- `archive/README.md` — do not load unless historical evidence is needed.
```

A task that changes `src/billing/**` routes to the Billing contract and reads
Auth only when the change actually touches that dependency.

## 11. Context loading protocol

Load the fewest documents that are sufficient for the task (`DOC-08`).

| Level | Load | Why |
|---|---|---|
| L0 | `AGENTS.md` | routing, red lines, structure |
| L1 | `ENGINEERING_STANDARDS.md`, `docs/README.md` | shared rules, ownership, routing |
| L2 | the requirements, contracts, and specs this task touches | task-specific authority |
| L3 | the current plan, changed source, its tests, runtime evidence | execution material |
| — | `docs/archive/**` | not loaded unless historical evidence is required |

Per-agent reading strategy:

| Agent | Read first | On demand |
|---|---|---|
| Feature Planner | requirements, architecture, module contracts | ADRs, reference implementation |
| Feature Implementer | current plan, module contracts | API, data model |
| Cross Reviewer | plan, cited rules, diff | requirements, test evidence |
| Apply Review Fix | finding, module contracts | involved tests |
| Orchestrator | project index, task state, acceptance criteria | agent reports |
| Module Introduction | module contracts, source | architecture, runtime, evaluation |

Expand the reading set by real dependency for cross-module work; never load the
whole `docs/` tree by default. When the project has no documentation index,
route through the existing README, the directory structure, and file search;
do not force a full documentation system.

## 12. Size guidance

About 600 lines is a review signal, not a hard limit (`DOC-05`). Line count
does not map to tokens: a dense interface table can cost more context than
prose. Suggested ranges, as guidance only:

| Document | Suggested lines | Loaded |
|---|---|---|
| `AGENTS.md` | 50–150 | default entry |
| `SKILL.md` | 50–200 | on skill trigger |
| Documentation index | 30–100 | per task |
| Engineering standard | 300–600 | non-trivial tasks |
| Module contract | 100–400 | per module |
| Feature plan | 100–300 | per task |
| Detailed test report | 100–500 | on demand |

Split when a document carries several independent responsibilities, when
different tasks need only a part of it, when unrelated sections are loaded
repeatedly, or when parts change at clearly different rates. Keep the
top-level file as an overview and index that links to its sub-files and never
restates their rules.

## 13. Documentation operation by task type

| Task | Documentation operation |
|---|---|
| Simple bug fix | no new plan; update a contract only when a rule changes |
| New feature in an existing module | update the existing module contract |
| New independent module | create its contract and update the index |
| Cross-module feature | update the affected contracts and create a plan |
| New public API | update the authoritative interface spec |
| Architecture change | update the Tech Spec or add an ADR |
| Document with too many responsibilities | evaluate a split by responsibility |
| Module replaced | update the contract and archive the obsolete document |

A new feature is not a new module, and a new module does not automatically need
the full product-delivery set; the project's mode still decides.
