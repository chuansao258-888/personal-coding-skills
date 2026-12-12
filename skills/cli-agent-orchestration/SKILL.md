---
name: cli-agent-orchestration
description: Orchestrate CLI coding agents (Codex, Claude Code, Qwen Code, Qoder, Antigravity, and similar) while keeping ownership of user discussion, research, architecture, plans, direction, and final code acceptance. Use whenever work is delegated to an external agent — implementation, bug fixes, plan or code review, audits, or parallel executors across worktrees — even if the user only names the executor or model.
---

# CLI Agent Orchestration

The current agent is the orchestrator. Follow the user's instructions, the repository's guidance, and the task contract. Project-specific models, build locks, and checkpoint rules belong in the repository.

## Core rules

The whole skill in fifteen lines; each points to its section.

1. **You own the thinking; executors own the typing.** Plans, specs, rulings and acceptance are yours. Executors code, fix, verify and critique. → Roles
2. **Restate before you design.** When a user's term can mean two things, confirm the reading in one line before building on it. → Roles
3. **Contract before code.** Every dispatch rests on written behaviour rules with stable IDs and named tests, a backend design and a performance contract. → Before dispatch
4. **Decide cheap things while planning.** Settle query plans with EXPLAIN, check visual direction with a static demo, and check reuse by reading the code. Measure at scale only once, for the chosen option. → Before dispatch
5. **Review the plan for real blockers.** One read-only plan review that stops only material-rework blockers; you verify and rule every finding, at most one round. → Before dispatch
6. **Split by structure, never by line count.** One responsibility per file; size is only a review signal. → Before dispatch
7. **Parallelise by files, not by topic.** Disjoint file sets run now in separate worktrees; an interface contract lets frontend and backend run at the same time. → Maximize parallelism
8. **Name every test and every ruling in the dispatch.** Executors under-deliver whatever is left unnamed. → Dispatch
9. **Snapshot at every hand-off.** Uncommitted work dies with its folder; WIP commits on the task branch survive. → Choose an executor
10. **Stop waste early.** Interrupt runs whose outcome is already decided, and make long measurements append to a file as they go. → Run and monitor
11. **Reports are leads, not evidence.** Read the raw log, read the core logic rule by rule, and compare screenshots with the approved design. → Review and accept
12. **Write everything, then verify once.** In a multi-lane round, executors only type-check and run the unit tests of the files they touched; you merge all lanes and run one combined check; the full suite runs once before release. → Batch verification
13. **Triage every failure.** Regression, outdated test, pre-existing on base, or flake. Executors never loosen a test. → Batch verification
14. **Ask only for real decisions.** Pushing, publishing, real-data changes and reversals of the user's decisions need the user. Decide the rest and report it. → Roles
15. **Leave only what you found.** Clean up exactly what you created, never a shared folder wholesale. → Close

## Roles

| Role | Owns |
|---|---|
| Orchestrator | User discussion, research, plans, architecture, interface specs, behaviour contracts, design rulings, executor choice and supervision, reading and judging the code, final acceptance. |
| Executor | Bounded coding, bug fixing, verification, and read-only plan or code review. Reports evidence, deviations, and design gaps; never sets scope, rules on design, or accepts its own work. |

**Direct small edits.** The orchestrator may itself make a change of roughly ten lines or fewer that implements a ruling it already wrote, or that only aligns tests with a recorded ruling — a full dispatch (worktree, prompt, run, review, cleanup) costs more than the change and adds risk. Anything larger, or any new behaviour, goes to an executor. Verify direct edits exactly as executor work.

**Restate ambiguous requests.** When a user's word has two plausible readings ("external" = an external program, or = outside the current feature?), restate your reading in one line, or ask, before designing or asking follow-up questions on top of it. A question built on a wrong reading costs a round trip and erodes trust.

Write plans and specs yourself; an executor may only critique them. When the user delegates decisions ("decide, report afterwards"), decide conservatively, record the ruling with its date and evidence in the plan, and report it. Still ask before irreversible actions on real data, installs, publishing or pushing, and anything that reverses an explicit user decision.

## Size the process to the task

| Tier | Example | Process |
|---|---|---|
| Small | one-line fix, test aligned to a ruling, dead-code removal | Direct edit or one batched dispatch → targeted tests → full run with the batch |
| Medium | a bounded fix or feature inside one module with a contract | Ruling → dispatch → logic review → at most 1 fix round → merge |
| Large | new module, cross-module or risky change | Plan → read-only plan review (1 round) → dispatch → logic review → at most 2 fix rounds → acceptance |

Batch several small items into one dispatch. Combine "audit + write the missing tests" into one task; split a separate fix round only when the audit finds a business defect.

## Review-loop limits

1. **Max rounds:** Medium 1 review→fix round, Large 2, Plan Review 1 (the planner or orchestrator revises the plan in place; plans never go through `$apply-review-fix`). At the limit with findings still open, stop and return `ESCALATED` with a 3–5 line summary of the disagreement and residual risk; the user or orchestrator chooses `ACCEPT_WITH_WAIVER`, `REJECT`, or manual takeover.
2. **Frozen re-review:** from round 2, only check whether each originally `OPEN` blocking finding meets its closure condition and whether the fix diff adds a new P1. No new findings on unchanged code; no rejection for naming, style, comments, or wording.
3. **Only P1 blocks:** P1 = functional error, data loss or corruption, security or privacy hole, failing test, violated explicit requirement, or broken contract. P2 is fixed only alongside a P1; P2-only gives `ACCEPT_WITH_NOTES`. P3 never blocks or loops.
4. **Mechanical fixes auto-close:** fixes to logic, state machines, concurrency, security, or architecture boundaries need an independent re-review. Fixes a deterministic command proves (added test, lint or type error, doc or link alignment) carry `Verification: Deterministic: <command>` plus its raw passing output and are `AUTO-CLOSED` by the orchestrator or one check.
5. **Disputes escalate:** a finding the fixer judges false, over-engineered (`SIMP-02`), or contrary to the user's latest intent becomes `DISPUTED` with `path:line` evidence; the user or orchestrator decides. Fixer and reviewer never argue it out.
6. **Real blockers only:** Plan Review raises only issues that force material rework (missing decisions, incompatible interfaces, wrong data flow, untestable rules), never hypothetical defenses or style advice.

## Skill routing

This skill is the hub; load the workflow skills explicitly — they do not load themselves.

| Step | Skill |
|---|---|
| Large-tier plan (you write it) | `$feature-planner` |
| Your logic review before merge | the Implementation checklist of `$cross-review` (you own the verdict) |
| Executor implementing a phase | tell executors that support skills (e.g. Codex) to use `$feature-implementer`; for others, the dispatch contract carries its gates |
| Executor fix round | `$apply-review-fix` the same way |
| Accepted module walkthrough | `$module-introduction` |

In orchestrated mode those skills defer rulings, acceptance, and commits to you.

## Before dispatch: contract first

Loose rulings produce code that passes tests with the wrong approach. Before any executor touches a module:

1. **Behaviour contract.** Write or update the module's contract in the repository: structure (owners, files), numbered MUST rules with stable IDs, and the acceptance test that proves each rule. A rule without a test, or a test without a rule, is a finding.
2. **Reference comparison.** When the product mirrors a reference implementation (an official client, upstream behaviour), add a rule-by-rule comparison. Resolve divergences to the reference's observed behaviour unless the user decided otherwise. Rank evidence live observation > reference static analysis > third-party code > legacy code. Start caching and performance work from the reference's strategy, measure, then optimize.
3. **Written ruling, one home.** Every design or performance discussion with the user becomes a dated ruling (user's words plus evidence) before dispatch. Each ruling lives in exactly one document (the module contract or the interface spec); plans and other docs link to it instead of restating it, so copies cannot drift. Diagnose user-reported bugs against the running app (logs, debug port, measurements) and name the faulty code path in the ruling.
4. **Structure.** Plans and dispatches state the module layout and the repository's layering rules, so god files never form. Split by structure, not by line count. A file is split when it holds several responsibilities, when one change drags unrelated parts along, when it has a real independently testable boundary, or when parallel writers need it. File and function size are review signals only: never raise a finding for size alone, and never split just to reach a number. Schedule splits after the current writer merges.
5. **Backend and performance before dispatch.** Behaviour rules alone are not a plan. Write the backend design: the data flow per user action; the exact tables, queries and indexes, new or reused; the IPC/API shapes, with fields, validation and errors; the existing functions to reuse, by name; the external operations called; the file layout. Write a performance contract: a latency budget per visible step; how each budget is met (local-first reads, batch limits, query shape and index, cache layers and keys, network calls per action including pagination, cancellation of stale work); worst-case sizes; a named test or measurement per budget. Add the open risks with their fallbacks. Tell the user the plan exists before dispatching.
6. **Decide query plans while planning.** For new or changed SQL, settle the access path yourself with the engine's plan output (`EXPLAIN QUERY PLAN` or the equivalent) on a small fixture. The plan shape decides, not timings, and it takes seconds. Without statistics, a planner may pick a prefix index: pin an existing index before adding a new one. Record the query, its index and the expected plan line. Implementation measures only the chosen variant, once, at production scale, and keeps that as an opt-in regression test that also asserts the plan line. Never benchmark rejected variants at scale. A multi-variant large benchmark matrix needs a written reason.
7. **Plan review.** Once the plan is complete, send it to one read-only executor that only stops real blockers that would force material rework (missing decisions, incompatible interfaces, wrong data flow, untestable rules), never hypothetical defenses or style advice. Every claim needs a `path:line` or a measured number. It attacks: design (edge cases of every rule, regressions of existing rule IDs); architecture (layering, and whether each reused function is reachable from its call site; DTOs, validation and fences; hidden second data or network paths; layout and one responsibility per file (size is only a signal); new external operations); performance (budgets checked against the real query shapes and index coverage, batch sizes, contention, cache invalidation, request storms, pagination, virtualization geometry); and gaps (rules without tests, tests that cannot prove their rule). Verify every finding against the code yourself, revise the plan in place (one round, no `$apply-review-fix`), record a ruling for each in the owning document, and dispatch only after every P1 is ruled.
8. **Dependencies are rulings.** A new third-party dependency needs your written ruling: why the standard library or an existing dependency cannot do the job, plus the exact pinned version. When parallel lanes need the same dependency, declare it once and merge the declarations at integration.
9. **Visual changes start from an approved demo.** For new screens or a new look, build a static demo on the product's real tokens and assets and get the user's OK before dispatch. The demo becomes the reference that review screenshots are compared against. If the product has user-tunable appearance (themes, wallpaper, transparency), shoot an appearance matrix and record measured contrast. Never give a page its own palette.
10. **Docs hygiene.** Follow `DOC-02`–`DOC-07` of the engineering standard (layout, templates and cleanup checklist: the `agent-guidelines-init` documentation standard). While researching or writing docs, move outdated documents to the archive with an index entry and repoint links; never silently delete them. Fold review-round rulings into the owning contract before dispatch, and run the cleanup checklist at every release or milestone.

## Choose an executor

- Keep the user's executor, model, and effort choices for related work until changed; fix rounds do not re-ask. If unset, ask once with a recommended default; if the user delegates, choose and report. Honour routing preferences ("use X more").
- Read each CLI's help and model list; smoke-test the exact model string (built-in and custom names look alike). Learn each one's limits: context (long tasks stop early, so slice the work: implement OR tests-plus-verify, fresh session per slice) and quota.
- On failure, quota exhaustion, or a stall: preserve the work, record the quota reset time, and fail over with the same contract plus a handoff. Never silently replace a model the user mandated.
- **Snapshot at every hand-off.** When an executor reports, stalls, or is about to be replaced, commit its worktree state as a clearly labelled WIP commit on its task branch. Uncommitted executor work disappears with the folder; branch commits survive. Squash the WIP commits at the final merge, and keep generated artefacts such as screenshots and test results out of the index.
- **Recover lost work from session logs.** If a worktree is lost, rebuild it at the old base and replay the executor's recorded edit payloads (for example `apply_patch` bodies in the CLI's session rollout), in order, skipping calls that failed. Patches the executor generated at run time cannot be replayed statically. Commit what replays as WIP, then hand the gap list to the next executor together with the spec.
- **Switch executors with a written handoff.** When you swap CLIs or models mid-task, give the new session: what happened, the WIP commit to start from, what is missing, the rulings that changed since the original dispatch, and any measured numbers. Resume the original session by ID when it still has quota, because it keeps its context.
- Never believe an executor's claim about tool limits without reading the raw log.
- Route by observed reliability: an executor that repeatedly ends before its verification finishes gets only read-only or verification-free work.

## Dispatch

- Use [the dispatch contract](references/dispatch-contract.md): cite rule IDs and repository rules by path, quote critical restrictions, and name every test to write — unnamed tests are under-delivered.
- Start a task only on a base that already contains the fixes it depends on (test journeys after the fixes they exercise); otherwise it rediscovers fixed defects.
- One writer per worktree; parallel writers get separate worktrees and branches with disjoint files. Share heavy dependency folders by link, and remove worktrees only with a method that cannot follow those links.
- Permissions follow the task and the user's authorization; reviews and audits are read-only. A skill never authorizes pushing, publishing, or touching live data.
- Tests are silent: headless browsers, recording ports instead of real shell, picker, or opener calls, no windows on the user's desktop.

## Run and monitor

- Use each CLI's noninteractive syntax ([CLI notes](references/cli-notes.md)); close stdin; record CLI, model, worktree, session and process IDs, start time, output file, and result. Resume only by explicit session ID of the same task.
- Every run has a wall-clock limit; compile-heavy commands also go through the repository's build lock and watchdog, with build parallelism capped through the environment. Executors run verification synchronously — never in their own background before exiting.
- Check progress about every 10 minutes (output tail, worktree diff, liveness), not every turn; rely on completion notifications in between and do useful work meanwhile. To wait for a condition (a build finishing, a file shrinking, a state change), use one background check that exits when the condition holds, not a monitor that reports every minute. Treat a run as stuck when output is unchanged ≈10 min and a second signal agrees (no CPU, no worktree writes); kill the process tree, keep artifacts, fail over.
- **Stop waste early.** If an executor spends wall time on work whose outcome is already decided (for example re-measuring a disqualified variant at scale), interrupt it. Kill the run, snapshot it, and resume the same session with the ruling. Do not let it run to completion.
- **Make long measurements interruption-proof.** Have executors append every measured number and plan line to a file as it is produced, so the numbers survive kills, quota limits and hand-offs. A non-interactive CLI may only print its report when it exits. Some CLIs keep tool output in their own session logs: search there before re-measuring.
- **Lock changes need a restart.** A process already waiting on the build lock keeps the old slot list after the lock script changes. Stop it while it is only waiting (no compiler child) so that the executor reruns the command.
- Respect the user's cap on parallel executors and check free memory first; after a host reap, inspect each worktree before re-dispatching and kill orphans.
- **Always keep a completion watcher.** While any executor runs, keep one lightweight background check that exits when a run finishes (its output gains the exit marker) or free memory falls below the floor, so a finished lane is refilled within minutes instead of sitting idle. Restart it in the same turn you dispatch or resume a run. If the host stops the watcher (for example a low-memory reap of idle background shells), check memory and the runs by hand at once, then ask the user once whether you may restart it after such stops; with that standing permission, restart it immediately after every stop and say so. Never let a reaped watcher leave lanes idle unnoticed.
- Unattended goals: keep the dispatch → review → merge loop going at the user's parallelism cap, decide per the delegation rule, and resume after quota refreshes instead of stopping.

## Maximize parallelism

Idle capacity is the most common cause of a slow task. Run as many executors as the user's cap, the machine and file disjointness allow, and keep every lane busy:

- **Plan for lanes.** Split queued work into slices with disjoint file sets (backend, a feature folder, shared components, CSS, docs). When one slice must wait for another's shared files (an app shell, command registration), start the parts that don't, and schedule the rest right after that merge.
- **Interface contract unlocks frontend/backend parallelism.** Once the plan fixes the API or IPC shapes field for field, the frontend lane codes against hand-written types and a fake or preview implementation, while the backend lane builds the real thing. At integration, regenerate the shared types, swap the hand-written types for the generated ones, and compile both together. Any mismatch is a contract defect, so fix the contract first.
- **Refill at once.** When an executor finishes, review it and dispatch the next slice in the same turn; never leave a lane empty while you wait for a long run.
- **Gate resources, not lanes.** Memory and CPU limits belong to the build lock (compile slots, a free-memory gate, capped build jobs and test workers), so lanes that only edit or run light tests never wait. Keep a background watch that stops new dispatches and drops back to the safe cap when free memory falls below a set floor or a reap happens.
- **Keep builds warm.** A new worktree takes over the warm build directory of the branch it starts from (hand-over only; two worktrees never alternate on one directory), so no task compiles every dependency from scratch.
- **Verify once per batch.** Executors iterate with targeted tests and run their full list once at the end; the orchestrator integrates several finished branches and runs one full verification. Timing assertions use best-of-N with headroom so parallel load cannot flake them.
- **Decide by files, never by topic.** "Both touch history / search / the player" is not a conflict. Before writing *wait*, *after X merges*, *next round* or *then dispatch*, list the files the queued work will edit and the files every running lane is editing right now (its remaining steps, not its whole task). Disjoint → dispatch now in its own worktree and integrate later (merge or cherry-pick). Overlap only in files the queued work replaces anyway → also dispatch now; resolve at integration.
- **Name the blocker.** Any "wait for X" in a plan, report or to-do must name the shared file that forces it. If you cannot name one, there is no blocker — dispatch.
- **Review findings are lanes.** Defects you find while an executor is still running go to a parallel fix lane when they touch files that lane is not editing; do not queue them as the next round of the same session.
- **End-of-turn check.** Before ending a turn: if running lanes < cap and any queued or known work exists, either dispatch it or state the file conflict that prevents it.
- **Ask before raising a user cap.** When resources allow more lanes than the user's cap, propose the higher number with the free-memory figure; the user decides.

## Batch verification

**Write everything first, then verify once.** In a round with several lanes, executors run only the type check and the unit tests of the files they touched — no full unit suite, no end-to-end specs, no screenshots unless the task is visual. When every lane of the round is written, merge them into one integration branch and run a single combined check: the full unit suite, every end-to-end spec the lanes touched plus the smoke set, at each required width, and the compiled-language checks if that code changed. Attribute each failure by file ownership and send it to the owning lane; its fix round reruns only the failed targets. Per-lane full runs repeat the same work, multiply memory pressure (parallel test runners and browsers are a common cause of host low-memory kills) and delay every lane. A lane that edits compiled code still runs that package's own tests, because they are cheap compared with a full build-and-test cycle and catch compile errors before integration.

Parallel executors run only targeted checks: lint and tests of the packages they touched (all of it, not just the edited files), type check — never workspace-wide lint or test runs unless the task changes workspace-wide code. Before each merge the orchestrator runs the touched tests plus a small fixed smoke set; for a shared component or contract it widens that set to the specs that exercise the shared piece (search for its users) instead of running everything. The full suite runs **once per round, right before release or publishing** — never per merge, not even for shared components, migrations or IPC changes. A change that regenerates shared types or IPC bindings is still verified on every stack it touches.

Triage each failure of the full run:

- **Regression** from a merged change → fix the business code (finding to the owner).
- **Outdated test** encoding a superseded design → the orchestrator records a ruling, then the test is updated to it. Executors never loosen a failing test on their own.
- **Pre-existing on the base** (the same test fails on the mainline before the change, often because an earlier merge did not update it) → confirm it on the base, record a ruling, tell the executor to skip it explicitly with a reason instead of editing it, and fix it once in its own change or at the release run.
- **Flake** → rerun that spec alone; accept only when green, and note it.

After fixing, rerun only the failed targets plus anything sharing their files; run the full suite once more only before the final merge. Each full run costs minutes, so never run it after every small fix.

## Review and accept

Executor reports and green tests are leads, not evidence. An executor's "fixed / all green" is often a narrower run than asked or a fix of an adjacent symptom — confirm in the raw log that the named failures now pass, and re-run the full verification yourself.

**Read the logic, rule by rule.** For each rule or acceptance ID: open the core changed functions, trace the runtime path (thread, surface, data flow, second page, restart, error, navigation), compare with recorded rulings and gates, and record a verdict (implemented as designed / defect with reason) in the plan. Reject a change that reverses a recorded decision unless the user reopened it. Wrong-approach patterns to look for:

- ordering applied per page (locally sorted, globally wrong); a keyset cursor whose comparator lacks a unique tiebreak;
- a background task disguised as pagination; one bad record failing a whole page;
- cache keys from unnormalised values; state reset on mount that defeats a cache; a loading state shown while local data is ready;
- a fix that changes a mechanism without reproducing the original failure;
- shared fixtures edited outside the task, residue left by a revert, dead code that would reintroduce rejected behaviour;
- platform or FFI code in non-platform layers, whole-file shell rewrites, machine-specific paths.

**Test strength:** a geometry test comparing containers equal by construction passes vacuously; prefer measurements of rendered content.

**UI merges:** green tests do not prove the screen matches the approved design, so compare executor screenshots side by side with the approved demo before accepting, and list each mismatch as a finding. With one reusable screenshot script kept in the repository, take headless screenshots of each affected screen at a wide and a narrow width, review alignment, overlap, and duplicate controls (check visibility — kept-alive hidden views make locators ambiguous), and show the key ones to the user.

**Status:** keep a per-rule status in the plan — planned / implemented / verified-live / defect — with commit and evidence. Merged-and-green is only *implemented*; *verified-live* needs a measurement in the real app, taken against a baseline captured before the change. A user-reported symptom in an *implemented* area is an acceptance defect.

## Close

- Rebase onto the current mainline, re-verify, then fast-forward. Move secondary refs (e.g. a local release branch) once at the end of the task, not after every merge. Follow the repository's commit and publication policy.
- After a verified merge, delete the task branch and its worktree (keep reference branches; never delete unmerged work without confirmation).
- **Clean up only what you created.** Other orchestrator sessions may share the repository and the worktree folder. Track every worktree, branch, build directory and background process you create by name, and remove only those. Before any cleanup, list the repository's worktrees and the other running agent sessions; leave anything you did not create and report it to the user. Never delete a shared parent folder wholesale (`rm -rf`, `rd /s /q`) while it may still hold another session's worktree — remove the folder only when no other worktree remains in it.
- After a read-only audit, confirm no writes occurred.
- Report what ran, what you verified, the decisions you made, what remains, and which claims are still unverified.
