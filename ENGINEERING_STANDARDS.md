# Personal Coding Skills Engineering Standards

This document is the canonical code-quality, architecture, consistency, and
verification standard for Personal Coding Skills. Plans, implementations, reviews, and
review fixes cite its stable rule IDs instead of copying or paraphrasing the
rules into multiple documents.

## Contents

- [Project Profile](#project-profile)
- [Precedence And Compliance](#precedence-and-compliance)
- [Clean Code And Readability](#clean-code-and-readability)
- [Logic And State](#logic-and-state)
- [Simplicity And Abstraction](#simplicity-and-abstraction)
- [Architecture And Boundaries](#architecture-and-boundaries)
- [Consistency](#consistency)
- [Foundation Layer And Enforcement Gates](#foundation-layer-and-enforcement-gates)
- [Errors And Resilience](#errors-and-resilience)
- [Testing And Verification](#testing-and-verification)
- [Security, Privacy, And Observability](#security-privacy-and-observability)
- [Documentation And Change Hygiene](#documentation-and-change-hygiene)
- [Evidence](#evidence)
- [Repository Language And Format Profile](#repository-language-and-format-profile)
- [Mandatory Decision Gates](#mandatory-decision-gates)

## Project Profile

- Purpose: publish seven reusable coding-agent skills with deterministic validation,
  safe Windows linking, and bilingual user documentation.
- Primary languages and formats: Markdown, YAML, JSON, Python 3, and PowerShell.
- Required validation commands: `python scripts/validate_skills.py`,
  `.\scripts\validate-skills.ps1`, and `git diff --check`.
- Shared or local policy: this standard is tracked and applies to contributors,
  local Codex work, and CI-reviewed changes.

## Precedence And Compliance

When instructions conflict, use this order:

1. Latest explicit user decision
2. Hard gates (`FOUND-02`): a checkable rule binds through its gate, and
   generating that gate is the highest-priority work after the user's decisions
3. Accepted plan and phase contract
4. Accepted architecture decision record
5. This standard
6. Existing local convention
7. General preference

Every non-trivial plan must cite applicable rule IDs in an Architecture
Contract. Implementations must provide Architecture Conformance Evidence.
Reviews must cite the violated rule IDs. A justified exception must state its
scope, reason, risk, and verification; never silently weaken a rule.

Applicability by project mode:

- `CLEAN`, `LOGIC`, `SIMP`, `ARC`, `CONS`, `FOUND`, `ERR`, `TEST`, `SEC`, `OBS`,
  `CHANGE`, `EVID`, and `DOC-01` apply to Standard and Full projects.
- `DOC-02`–`DOC-07` apply to Full and product-delivery projects only.
- `DOC-08` applies whenever a project keeps a documentation tree.
- Lite projects follow `AGENTS.md` red lines and may skip this standard.

## Clean Code And Readability

### CLEAN-01 Readable Control Flow

- Prefer guard clauses and early returns when they make the main path easier to
  read.
- Keep the happy path visible and keep failure or rejection branches explicit.
- Avoid unnecessary `else` blocks after an unconditional return, throw, break,
  or continue.
- Do not hide business flow in nested callbacks, nested ternaries, reflection,
  metaprogramming, or generic pipelines without a demonstrated need.
- Treat nesting deeper than three logical levels as a review signal, not an
  automatic failure. Simplify it or explain why the nested structure represents
  the domain more clearly.

### CLEAN-02 Cohesive Functions, Classes, And Modules

- Give each function, class, and module one coherent responsibility and one
  primary reason to change.
- Keep related state, invariants, and rules close enough to understand locally.
- Split code by behavior or boundary, not by arbitrary line-count targets.
- Do not extract a helper that merely renames one expression or forwards every
  argument unchanged.
- A local requirement should change the smallest coherent set of files.

### CLEAN-03 Meaningful Naming And Domain Vocabulary

- Use names that describe business meaning, outcome, or role rather than
  implementation trivia.
- Avoid context-free names such as `data`, `info`, `temp`, `item`, `manager`,
  `handler`, `helper`, `process`, or `doWork` unless the surrounding scope makes
  the meaning unambiguous.
- Name booleans as questions or predicates, such as `isReady`, `hasAccess`,
  `canRetry`, or `shouldPersist`.
- Use one canonical term for the same concept across code, API, persistence,
  events, tests, logs, and documentation.
- Do not encode temporary sequence numbers, author names, or `final`/`new`/`old`
  suffixes into durable names.

### CLEAN-04 Comments Explain Why

- Use comments for intent, invariants, constraints, non-obvious trade-offs,
  protocol quirks, and safety reasoning.
- Do not restate what readable code already says.
- Prefer a better name or a smaller coherent function over a comment that
  compensates for unclear code.
- Update or remove comments when behavior changes.
- Do not keep commented-out code, temporary debug notes, or ownerless TODOs.
- Public documentation comments must describe observable contracts, not private
  implementation steps that can drift.

### CLEAN-05 Explicit Data Transformations

- Make validation, normalization, mapping, unit conversion, and defaulting
  visible at the boundary where they occur.
- Avoid chains of nearly identical DTOs or maps when no boundary semantics are
  added.
- Preserve field meaning, units, nullability, versioning, and error semantics
  across transformations.
- Name lossy conversion, truncation, clamping, fallback, and redaction directly.

### CLEAN-06 Complexity Signals Are Not Mechanical Quotas

- Treat long functions, high nesting, many parameters, large constructors, and
  high dependency counts as prompts to inspect responsibility.
- Do not fail code only because it crosses an arbitrary size threshold unless
  the repository has an approved, measured limit.
- Prefer a readable cohesive unit over mechanical fragmentation into tiny
  pass-through methods.
- Record why unavoidable complexity exists and protect it with focused tests.

## Logic And State

### LOGIC-01 One Authoritative Rule And State Owner

- Every important business rule has one authoritative implementation.
- Every mutable state and transition has one explicit owner.
- Other modules call behavior-oriented contracts instead of reproducing rules
  or mutating internal state directly.
- A replacement removes or delegates the superseded path so two authorities
  cannot drift.

### LOGIC-02 Distinguish Outcomes

Keep these outcomes distinguishable when relevant:

- legal empty result
- business rejection
- malformed or invalid input
- internal failure
- external dependency failure
- timeout or cancellation
- concurrency conflict
- deliberate degradation

Do not collapse different meanings into `null`, `false`, an empty collection,
or a generic success response.

### LOGIC-03 Preserve Ordering, Invariants, And Atomicity

- State required operation order and invariants close to the authoritative code.
- Identify which operations are atomic and which external effects occur outside
  the transaction.
- Do not rely on UI duplicate prevention or "normally once" execution when
  duplicate or concurrent work has real impact.
- Use the simplest mechanism that satisfies the risk: constraint, version,
  idempotency key, state transition, lock, compare-and-set, outbox, or
  compensation.

## Simplicity And Abstraction

### SIMP-01 Minimal Correct Change

- Make the smallest complete change inside the accepted boundary.
- Prefer direct, linear, named control flow.
- Do not broaden a feature into a refactor, framework, migration, or future
  roadmap item.
- Small local duplication is preferable to a false shared abstraction.
- Remove obsolete branches, configuration, tests, and comments replaced by the
  change.

### SIMP-02 New Complexity Must Earn Its Keep

Treat every new behavior-affecting variable or parameter, gate or threshold,
fallback, retry, default, and compatibility branch as a control surface. Add it
only for a current requirement or evidenced failure mode, with a concrete
consumer or trigger and focused verification. Hypothetical flexibility,
defense-in-depth, and future-proofing are not sufficient justification.

Before adding an interface, factory, strategy, adapter, bridge, registry,
pipeline, context, base class, generic helper, cache, retry, fallback, or
compatibility layer, record:

1. the current problem it solves;
2. the real variation or boundary;
3. current implementations and callers;
4. the concrete cost of a direct implementation;
5. why the abstraction is easier to understand and verify now.

Prefer the direct path when it already satisfies the requirement. "It may be
useful later" is not sufficient.

### SIMP-03 Avoid Hidden Coupling And Generic Containers

- Do not create God services, global mutable contexts, generic business
  managers, or dumping-ground utility modules.
- Prefer composition over inheritance.
- Put code in shared/common/core only when its contract is stable and genuinely
  cross-capability.
- Make dependencies explicit rather than retrieving them through globals or
  unrelated service locators.

## Architecture And Boundaries

### ARC-01 Capability Cohesion And Change Locality

- Organize code around a clear capability and change reason.
- Keep a change within the smallest coherent module set.
- Do not scatter one behavior across generic controller/service/repository/helper
  folders without a real boundary.

### ARC-02 Dependency Direction And Acyclicity

- Follow the repository's established dependency direction.
- Domain behavior must not depend on HTTP, database, MQ, provider SDK, UI, or
  framework implementation details.
- Do not access another capability's internal repository or storage model.
- Do not introduce module, service, or package cycles.

### ARC-03 Stable Boundaries And Information Hiding

- Collaborate through the smallest stable contract that expresses intent.
- Use the narrowest practical visibility.
- Do not leak persistence entities, provider SDK models, internal prompts, or
  transport details across capability boundaries.
- Every layer and conversion must add protocol translation, orchestration,
  rules, permission, transaction ownership, or infrastructure isolation.

## Consistency

### CONS-01 Follow Local Conventions

- Match naming, layout, construction, dependency injection, DTO/type, exception,
  logging, null handling, import, formatting, and test conventions in the
  touched area.
- Do not mix a style migration or unrelated formatting into feature work.
- When local conventions conflict, use the closest maintained code and document
  the choice.

### CONS-02 Keep Contracts Consistent Across Surfaces

- Keep API, DTO, event or stream, database, configuration, tests, and
  documentation consistent end to end.
- When configuration changes, update defaults, environment documentation,
  validation, and tests together without exposing secret values.
- Preserve one term and one semantic meaning across producer and consumer.

## Foundation Layer And Enforcement Gates

### FOUND-01 One Entry Point Per Repeated Pattern

- Every pattern that recurs across a surface (UI controls, outcome feedback,
  floating positions, motion and layer tokens, formatters, copy; backend error
  classification, retry, command shell, background tasks, storage access,
  logging and redaction, time and ids, HTTP clients, limits) has exactly one
  entry point: a component, function, type, token, or module.
- Code reaches the pattern only through that entry point. A second, parallel
  implementation is a blocking review finding, even when it works.
- When the project declares a foundation layer, it outranks the rest of this
  standard for its surface; only a later explicit user decision overrides it.

### FOUND-02 Hard Gate First (Highest Priority)

- Any rule a tool can check ships as a hard gate in the same change that
  introduces it: a compiler or linter ban, a hook, a scan or architecture test,
  or a size or geometry test that exits non-zero. Prose alone does not enforce
  a checkable rule; a text-only checkable rule is a blocking review finding.
- Generating, installing, and proving gates comes before other work in the
  phase. A phase, plan, or project setup whose gates are missing is not done.
- Only rules no tool can decide stay text, and they say why.
- Prefer the strongest available tool: compile-time bans (for example Clippy
  `disallowed-methods`, typed error enums) over syntax-tree lint (ESLint
  `no-restricted-syntax`, ast-grep, Ruff banned APIs) over text scans.
- Guards only tighten. Loosening a pattern, widening an allowlist, skipping or
  ignoring a guard test needs an explicit user decision with its date.

### FOUND-03 Ratchet Freeze And Shrink-Only Exceptions

- When a rule is adopted on existing code, record a baseline of current sites
  per rule and file; from that day new or changed code may not add a site.
  Counts may only fall; the baseline is rewritten only downward.
- Exceptions live in one allowlist per rule with path, reason, and the user's
  consent date. Any increase of a baseline or allowlist requires a waiver line
  quoting the user's words and date in the commit message.
- Stock sites migrate by plan; a migrated rule moves from the ratchet to the
  strongest guard in `FOUND-02`.

### FOUND-04 Navigational Errors And Reuse Lookup

- Every guard message names the entry point to use (path and one-line usage),
  so an agent that hits it can correct itself. Before an entry point exists,
  the message names its planned home and forbids a parallel helper.
- Keep a generated reuse catalog of shared exports (path, signature, first doc
  line), refreshed by a gate that fails when it is stale, and a cheap search
  command. Search it before writing any helper, hook, or component.
- New functions and components are compared with the catalog (lexical or
  embedding similarity); an overlap above threshold fails with the existing
  symbol's location. The only exemption is an inline reuse-ignore comment with
  a reason, and every exemption is ruled in review.
- Duplicate code detection (token clones in changed files) and architecture
  tests (dependency direction, where infrastructure types may be defined) back
  up the catalog.

### FOUND-05 Layered Gates Nobody Can Skip

- Run gates at every layer an agent passes: after each edit (only the edited
  file, under a second), at commit (staged files), at merge into an integration
  or main branch (full check), and at release (full check that no skip switch
  can bypass).
- Block bypasses mechanically: skip-verify flags, hook-path overrides, and
  edits of the hook directory are refused by the agent harness. A crashing gate
  counts as failure, never as success.
- Hand-off snapshot commits on task branches may run gates in warning mode so
  work is never lost; integration merges always run them in failure mode.
- Standard gate set beyond the foundation rules: focused-only tests and new
  skipped tests or fewer assertions (TEST-02), contract drift between producer
  and generated consumer types (CONS-02), append-only migrations, pinned
  dependencies with a recorded reason, secrets and machine paths (SEC-01), and
  paired documentation changes (DOC-01).

## Errors And Resilience

### ERR-01 Validate At Boundaries

- Validate untrusted or external input before domain, provider, model, tool, or
  persistence calls.
- Return or raise an outcome that preserves the cause category.
- Include actionable context without exposing secrets or sensitive payloads.

### ERR-02 Do Not Hide Failures

- Do not catch broad exceptions and silently convert them to empty success,
  `null`, or a default value.
- Log at the boundary that can add meaningful context; avoid duplicate stack
  traces at every layer.
- Preserve cancellation and interruption semantics.

### ERR-03 Resilience Must Be Deliberate

- Every fallback, retry, cache, default, circuit breaker, and degradation path
  needs an explicit trigger, limit, outcome, observability signal, and test.
- Do not add resilience behavior merely because a failure can be imagined.
- State whether retries are safe and how duplicate effects are prevented.

## Testing And Verification

### TEST-01 Test Observable Behavior

- Prefer public interfaces, user-visible behavior, and stable contracts.
- Verify payloads, ordering, state transitions, and failure semantics, not only
  that a mock was called.
- Keep tests deterministic and independent from real secrets or uncontrolled
  external systems.

### TEST-02 Cover Boundaries And Regressions

- Cover success, legal empty, invalid, boundary, disabled, unavailable,
  timeout, cancellation, concurrency, and failure cases when relevant.
- A behavioral bug fix should include a regression test that fails without the
  fix whenever a stable seam exists.
- Test defaults, missing values, invalid values, and overrides when
  configuration changes.

### TEST-03 Verify From Narrow To Broad

Run, in order where applicable:

1. targeted tests for changed behavior;
2. relevant module or integration suites;
3. lint, format, typecheck, and build;
4. manual UI or runtime checks;
5. final diff, secret, debug, and stale-reference inspection.

Record checks actually run. Never claim a manual or live check that was not
performed.

## Security, Privacy, And Observability

### SEC-01 Protect Secrets And Sensitive Data

- Never commit or log API keys, tokens, credentials, private connection values,
  raw user data, prompts, tool arguments, or provider payloads.
- Use environment variable names and redacted examples in documentation.
- Enforce authentication, authorization, tenant, and resource boundaries at
  every externally reachable path.
- Review both success and failure logs for accidental data exposure.

### OBS-01 Make Important Outcomes Observable

- Log or measure decisions that operators need to diagnose without exposing
  sensitive content.
- Use stable event names and useful identifiers.
- Distinguish rejection, timeout, retry, degradation, and internal failure.
- Remove temporary diagnostics before handoff.

## Documentation And Change Hygiene

### DOC-01 Keep Documentation Paired With Behavior

- Update architecture, schema, configuration, workflow, and module documents in
  the same change as behavior.
- Keep every required language version synchronized.
- Mark planned, historical, cancelled, diagnostic, and unverified work
  honestly.

### DOC-02 One Home Per Rule

- Every behaviour rule, ruling, and interface decision has exactly one home:
  the module contract or interface spec that owns it. Plans, reviews, and
  other documents link to that home by rule ID instead of restating it.
- Rule IDs are stable: never renumber or reuse one. A changed rule keeps its
  ID and records the date, reason, and source of the change; a removed rule
  is marked superseded and points to its successor.
- When a review round produces rulings, fold them into the owning contract
  before implementation; the plan keeps only the decision log and links.

### DOC-03 Typed Documents In A Predictable Layout

- Keep one purpose per document: plan (one feature or phase, temporary),
  module contract or architecture (current truth, permanent), interface spec
  (wire or IPC contract), runbook or guide, decision record, and archive.
- Place them in a documented layout (for example `docs/plans/`,
  `docs/architecture/modules/`, `specs/`, `docs/archive/`) and keep an index
  page per folder. Run logs, scratch notes, and transcripts stay out of the
  documentation tree.
- Name files by subject in kebab-case, not by date or author.

### DOC-04 Status And Provenance On Every Living Document

- Start each plan and contract with one status line: PLANNED, IN REVIEW,
  IMPLEMENTED (commit), VERIFIED-LIVE (evidence), DONE, CANCELLED, or
  ARCHIVED, plus the date. Update it in the same change that moves the state.
- Every ruling records its date, who decided, the user's words when the user
  decided, and evidence by `path:line`, command output, or measurement.
  Separate verified facts from assumptions and open questions.
- Never present planned, cancelled, or unverified work as current behaviour.

### DOC-05 Write For The Next Reader

- Lead with the current state and the decision; history goes below or into
  the archive. Prefer tables for rules (ID, MUST, test) and short prose for
  reasons.
- Treat about 600 lines as a review signal, not a hard limit. Split when a
  document carries several independent responsibilities, when different tasks
  need only a part of it, when unrelated sections are loaded repeatedly, or
  when parts change at clearly different rates.
- Split by subject into sub-files and keep the top-level file as an overview
  and index. The top-level file links to its sub-files and never restates
  their rules (`DOC-02`).
- Use plain words and the product's vocabulary, define abbreviations once,
  and cite code by `path:line`. Do not paste logs, transcripts, or secrets.
- Every relative link and path reference must resolve; check them before
  handoff.

### DOC-06 Archive, Never Silently Delete

- Move outdated, superseded, or finished documents to the archive folder
  with an index entry (date, reason, successor) and repoint every inbound
  link in the same change.
- Delete a document only when it never held decisions or evidence (for
  example a scratch draft), and say so in the change description.
- Review the documentation tree at each release or milestone: archive what
  is DONE or SUPERSEDED, fix drift between contracts and code, and remove
  duplicated rulings.

### DOC-07 Product Delivery Documents Trace Requirements To Evidence

- A product-facing or acceptance-judged project keeps three living documents:
  `docs/prd.md` (what and why: problem evidence, goals and metrics, roles,
  requirements, non-goals), `docs/tech-spec.md` (how: architecture, components,
  data, interfaces, threat model, decisions), and `docs/test-report.md`
  (evidence: results, measurements, defects, sign-off).
- Each owns its IDs: the PRD owns `G-`, `M-`, `FR-`, `NFR-`, `SR-`, and `UR-`;
  the Tech Spec owns `ADR-`, `API-`, and `TH-`; the Test Report owns `TC-` and
  `BUG-`. Feature plans and reviews link to these IDs instead of restating them.
- Write the PRD before design and code, and the Tech Spec before parallel
  implementation. Every `P0` requirement and every metric traces to a design
  section, a test, and a measured result; a gap in that chain is a finding.
- The Test Report holds only measured results tied to a commit, environment,
  and date. Unrun tests read `NOT RUN`; never pre-fill expected numbers.

### DOC-08 Progressive Context Loading

- Load the fewest documents that are sufficient for the task. Start from the
  entry point (`AGENTS.md`), then the standard and the documentation index,
  then only the contracts, interface specs, and plans the task touches.
- Route through the documentation index instead of reading the whole tree. Do
  not load unrelated contracts, and do not load the archive unless historical
  evidence is required.
- Expand the reading set only by real dependency: a contract the change
  touches, or a module it depends on.
- Every document states its owner and its scope, so a reader can decide
  whether to load it without opening it.

### CHANGE-01 Cleanup Is Part Of The Change

- Remove superseded code, duplicate rules, dead branches, stale configuration,
  obsolete tests, comments, and TODOs.
- Search for stale names and references before handoff.
- Preserve unrelated user changes and avoid unrelated formatting churn.

### CHANGE-02 Keep Git Changes Reviewable

- Inspect branch and worktree status before editing.
- Stage only explicit reviewed paths in a mixed worktree.
- Use one focused commit for an accepted phase when repository policy requires
  it.
- Do not stash, reset, discard, force-push, or bundle unrelated work to satisfy
  a workflow gate.

## Evidence

### EVID-01 Evidence Is Required At Every Gate

Plans record applicable rule IDs and required proof. Implementations record
actual ownership, dependency, public/data, transaction, error, complexity,
cleanup, and verification evidence. Reviews check those claims against the
diff, code, tests, and runtime results.

For each rule, the evidence is what the rule itself names: the changed path
and its tests (`CLEAN`, `LOGIC`, `TEST`), the owner, callers, and dependency
direction (`ARC`, `SIMP`), the boundary and failure window (`ERR`, `LOGIC-03`),
or the diff, cleanup search, and commands actually run (`CHANGE`, `DOC`).
Cite `path:line`, command output, or a measurement.

A checkbox without a file, diff, command, test, or runtime artifact is not
proof.

## Repository Language And Format Profile

### LANG-PY-01 Python Validators Stay Deterministic

- Use the Python standard library unless an approved requirement justifies a
  dependency.
- Use `pathlib.Path` for paths and explicit UTF-8 for text.
- Keep validation functions small, named by the invariant they check, and
  collect actionable failures before returning a non-zero exit code.
- Use type hints for public functions and non-obvious data structures.
- Preserve the dependency-free Linux/Windows CI contract.

### LANG-PS-01 PowerShell Scripts Fail Safely

- Set `$ErrorActionPreference = 'Stop'` for repository automation.
- Use `-LiteralPath` for user or computed paths and resolve targets before
  moving or linking directories.
- Check native command exit codes and convert failures into actionable errors.
- Back up an existing skill before replacement and restore it if link creation
  fails.
- Do not hide destructive operations in pipelines or cross-shell commands.

### LANG-MD-01 Markdown Is Navigable And Bilingual Where Required

- Use stable headings, relative repository links, balanced fences, and concise
  code blocks.
- Keep the Chinese and English README sections semantically synchronized in the
  same change.
- Use Mermaid for maintainable workflow diagrams; use generated bitmaps only
  when they materially improve comprehension and can be stored in the repo.
- Do not add auxiliary README or changelog files inside individual skills.

### LANG-DATA-01 Manifest And Workflow Files Have One Authority

- `skills-manifest.json` is the only publication allowlist.
- Skill names, manifest paths, directory names, frontmatter, and UI metadata
  must agree.
- YAML and JSON remain UTF-8, use stable ordering, and avoid duplicated
  configuration authority.
- GitHub Actions use least-privilege permissions and current supported action
  majors verified from their official repositories.

## Mandatory Decision Gates

Before editing, answer:

1. Where does this behavior belong and who owns its state?
2. Does an authoritative rule or real abstraction already exist?
3. What branches, dependencies, states, transactions, fallbacks, and public
   surfaces will the change add?
4. What can be removed or implemented more directly?
5. Which rule IDs and tests prove the change is readable, correct, and scoped?

Before handoff, verify:

- the main path is readable and avoidable nesting is gone;
- names, comments, errors, data models, and tests follow local conventions;
- ownership, dependency direction, and public surfaces remain clear;
- failure and fallback semantics are explicit;
- superseded code and temporary diagnostics are removed;
- targeted and broader verification evidence is recorded.
