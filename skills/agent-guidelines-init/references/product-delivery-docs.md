# Product Delivery Documents

Load on demand: Full mode, product-facing or acceptance-judged projects only.

Templates for rule `DOC-07` in `ENGINEERING_STANDARDS.md`: the PRD says
**what and why**, the Tech Spec says **how**, and the Test Report proves
**that it works**. Use them for product-facing repositories, course or client
deliverables, and any system whose acceptance is judged against requirements.

```text
docs/
  prd.md            what and why: problem, goals, metrics, roles, requirements
  tech-spec.md      how: architecture, components, data, interfaces, ADRs
  test-report.md    evidence: test results, measurements, defects, sign-off
  plans/            per-feature plans; they link to FR/NFR IDs, never restate them
```

Order: write the PRD before diagrams and code; write the Tech Spec before
parallel implementation starts; fill the Test Report only from measured runs.
Treat about 600 lines as a review signal, not a hard limit (`DOC-05`). Split
when a document carries several independent responsibilities or when tasks
need only a part of it, for example `docs/tech-spec/contracts.md`, and keep
the top file as an overview and index that never restates its sub-files.

`docs/tech-spec.md` is the entry point for technical documentation: global
architecture, stack, decisions, and links to the documents that own the
details. Module behaviour stays in the module contracts under
`docs/architecture/modules/`, and wire or IPC contracts stay in `specs/`. Never
keep a second module design document; one home owns the rules and the others
link to it (`DOC-02`).

## 1. ID ownership

Each ID has exactly one home (`DOC-02`). Other documents link to it.

| Prefix | Meaning | Home |
|---|---|---|
| `G-` | goal | PRD |
| `M-` | success metric (baseline, target, method) | PRD |
| `FR-` | functional requirement | PRD |
| `NFR-` | non-functional requirement (performance, availability, compatibility) | PRD |
| `SR-` | security, privacy, or compliance requirement | PRD |
| `UR-` | usability requirement | PRD |
| `ADR-` | architecture decision | Tech Spec |
| `API-` | interface or endpoint contract | Tech Spec (or `specs/`) |
| `TH-` | threat and its control | Tech Spec |
| `TC-` | test case or scenario | Test Report |
| `BUG-` | defect | Test Report (or the issue tracker, linked) |
| `MOD-` | module behaviour rule | the module contract in `docs/architecture/modules/` |

Keep the type prefix first and add a module infix for new IDs, so a search by
type still works: `FR-INV-001`, `API-INV-001`, `TH-INV-001`, `TC-INV-001`,
`MOD-INV-001`. Existing IDs are never renumbered to match a new convention
(`DOC-02`); the infix applies to IDs created from now on.

## 2. Traceability matrix

Keep this table in the Test Report and keep it current. Every `P0` requirement
and every metric needs at least one row with a result. An empty Result cell is
`NOT RUN`, never a guess.

```markdown
| Requirement | Design (Tech Spec) | Test | Result | Evidence |
|---|---|---|---|---|
| FR-04 duplicate invoice rejected | §2.3 `InvoiceRegistry.register` | TC-012 | PASS | `test/InvoiceRegistry.ts:88`, commit 1a2b3c4 |
| M-01 duplicates blocked = 100 % | §2.3, ADR-002 | TC-030..TC-034 | 5/5 blocked | scenario log, 2026-12-20 |
```

---

## 3. PRD template (`docs/prd.md`)

```markdown
# <Product> — Product Requirements
Status: IN REVIEW (2026-12-12)

## 1. Problem statement
- Who is affected, how often, and what it costs them.
- Evidence table: claim | source | type (report, paper, dataset, interview,
  observation) | verified? Never state an unverified figure as fact.
- Current solutions and their limits; why the proposed approach (for example
  blockchain, ML, automation) is needed and why a simpler one is not enough.
  Include the strongest counter-argument and answer it.

## 2. Goals, metrics, and non-goals
| ID | Goal | Metric ID | Baseline | Target | How measured |
- Non-goals: what this release will not do, and why (stops scope creep).

## 3. Users, roles, and permissions
- Persona table: role | needs | pain today | what they gain.
- Permission matrix: action × role (allowed / denied / conditional).

## 4. User journeys
- Main path end to end (swimlane or flowchart, Mermaid preferred).
- Key exception paths: rejection, timeout, default, cancellation, abuse.
- State machine for the core entity when it has a lifecycle.

## 5. Functional requirements
| ID | Priority | Requirement | Preconditions | Steps | Expected result | Errors and edge cases |
- Priority: P0 = MVP, must pass acceptance; P1 = planned bonus; P2 = stretch.

## 6. Non-functional, security, and usability requirements
- NFR: performance (latency, throughput), availability, compatibility
  (browsers, wallets, devices), maintainability. Every row has a number.
- SR: authentication, authorization, data minimisation, on-chain/off-chain or
  client/server data split, secrets, compliance (privacy law, licensing).
- UR: feedback, error messages, accessibility, target usability score.

## 7. Wireframes and page inventory
| Page | Element | Action | State feedback | FR |
- Low-fidelity wireframes or screenshots for every page a P0 flow touches.

## 8. Constraints, risks, ethics, and regulation
## 9. Release scope and milestones
## 10. Open questions
## 11. Change log (dated; who decided; link to ruling)
```

## 4. Tech Spec template (`docs/tech-spec.md`)

```markdown
# <Product> — Technical Design
Status: IN REVIEW (2026-12-12) — implements PRD as of commit <hash>

## 1. Architecture overview
- System context diagram (actors and external systems) and container diagram
  (frontend, API, workers or indexers, databases, storage, chain or third
  parties). Mermaid preferred; keep exported images next to the source.
- Technology stack with pinned major versions and the reason for each.
- Requirement coverage: which section implements which FR/NFR/SR.

## 2. Core component design
One subsection per component or module: responsibility, public interface,
state, invariants, errors, and the FR IDs it serves.

When the system includes smart contracts, also give:
- Contract list, inheritance, and the cross-contract call graph.
- State variables, structs, mappings, enums, and the state machine.
- Function table: signature | caller role / modifier | checks | state change |
  events | reverts.
- Security design: access control, reentrancy, replay (nonces, EIP-712),
  pause, upgrade policy, arithmetic and rounding, oracle or time assumptions.

## 3. Data model and synchronisation
- ERD and table definitions: columns, keys, foreign keys, indexes and the
  query each index serves.
- On-chain / off-chain or service-to-service synchronisation: source of
  truth, idempotent writes (natural keys), retries, ordering, reorg or replay
  handling, and how lag is measured.

## 4. Interface contracts
| ID | Method + path | Auth | Request | Response | Errors |
- Authentication flow (for example SIWE → JWT), error-code convention, and
  versioning and compatibility rules.

## 5. Key sequences
Two or three sequence diagrams for the hardest cross-boundary flows, for
example sign in wallet → transaction mined → indexer stores → API serves →
UI refreshes. Mark every trust boundary and failure branch.

## 6. Security and threat model
| ID | Threat | Asset | Control | Test |

## 7. Deployment and DevOps
- Environments (local, test network, production) and topology.
- Environment-variable table: name | used by | example | secret? (never real
  values).
- CI/CD stages: lint, unit tests, coverage, static analysis, build, deploy,
  smoke test. Note the cold-start, quota, and expiry limits of the platform.

## 8. Architecture decisions
| ID | Decision | Options considered | Choice | Why | Trade-off accepted |
Aim for 3–5 real decisions; a decision without a rejected option is not one.

## 9. Open technical questions and change log
```

## 5. Test Report template (`docs/test-report.md`)

```markdown
# <Product> — Test and Evaluation Report
Status: PLANNED (2026-12-12) | EXECUTED (commit <hash>, <date>)

## 1. Overview and environment
- Scope, test dates, commit hash and tag under test.
- Environment: networks and chain IDs, deployed addresses with explorer
  links, frontend and API URLs, tool versions (compiler, framework, runtime).
- Entry and exit criteria, written before testing starts.

## 2. Summary
| Suite | Cases | Passed | Failed | Skipped | Coverage (line / branch) |
- One paragraph: does the build meet the exit criteria?

## 3. Unit and integration tests
- Per component: what is covered, coverage numbers, notable cases (revert
  paths, boundaries, fuzz and invariant properties).

## 4. Performance and cost
- Latency, throughput, indexer or queue lag, cold start.
- For smart contracts: gas per transaction type (min / avg / max) and cost at
  a stated gas price and token price, with the date of those prices.

## 5. Security analysis
- Static analysis and scanners: tool, version, command, findings by severity.
- Triage table: finding | severity | verdict (fixed / false positive /
  accepted risk) | reason | commit.
- Manual checklist results against the Tech Spec threat model.

## 6. API and end-to-end tests
- API cases including invalid input, authentication failure, and permissions.
- E2E runs of every P0 journey on the deployed environment, with
  transaction hashes, timings, and screenshots or recordings.

## 7. Scenario and impact evaluation
- One row per PRD metric: metric | baseline | target | measured | verdict.
- Abuse and failure scenarios with expected versus observed behaviour.
- User testing: participants (count and profile), tasks, completion rate,
  usability score (for example SUS), quotes, and what changed as a result.

## 8. Traceability matrix (see §2 of the standard)

## 9. Defects and known limitations
- Defect table: ID | severity | found in | status | fix commit.
- Severity distribution and fix rate.
- Known limitations, technical debt, and recommended next steps.

## 10. Sign-off
Verdict against the exit criteria, the commit it applies to, the date, and who
signed off. A conditional pass lists every open condition.
```

## 6. Honesty rules

- Never fill a Result, Measured, or Coverage cell with an expected value. A
  test not yet run reads `NOT RUN`; a measurement not yet taken reads `TBD`
  with the planned method.
- Every result names the commit and environment it came from. Re-run and
  update the commit when the code under test changes.
- Evidence claims cite a source a reader can open; interview and survey data
  state the sample size.
