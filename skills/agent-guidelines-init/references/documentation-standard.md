# Documentation Standard

Load on demand: Full mode only (see `SKILL.md`).

Practical companion to rules `DOC-01`–`DOC-07` in `ENGINEERING_STANDARDS.md`.
Use it when initializing a repository's documentation, writing a plan or
contract, or cleaning up a documentation tree. For the PRD, Tech Spec, and
Test Report of a product-facing project (`DOC-07`), use the
[product delivery documents](product-delivery-docs.md) templates.

## 1. Layout

```text
docs/
  README.md                 index: what each folder holds, links to the indexes below
  prd.md                    product requirements (DOC-07, product-facing projects)
  tech-spec.md              technical design (DOC-07)
  test-report.md            test and evaluation evidence (DOC-07)
  plans/                    one plan per feature or phase (temporary)
    README.md               index with status per plan
  architecture/             current truth (permanent)
    code-layout.md          file-level layout and structure rules
    modules/<module>.md     module contracts: rules, structure, tests
  decisions/                optional dated decision records
  archive/
    README.md               index: date, document, reason, successor
specs/                      interface specs (wire, IPC, file formats)
```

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
| Rule ID | MUST | Test |
|---|---|---|
| `MOD-B03` | Reads use the read pool; never wait on the writer. | `mod_b03_read_not_blocked_by_writer` |
```

A rule without a test, or a test without a rule, is a finding.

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
## 4. Phases and verification
## 5. Deferred
## 6. Open questions
## 7. Decision log (dated; links only)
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
