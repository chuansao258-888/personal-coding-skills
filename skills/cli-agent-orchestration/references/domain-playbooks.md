# Domain playbooks

Load only the section the task needs. The general orchestration loop lives in
`../SKILL.md`; these are project-type specifics.

## 1. SQL and query plans

Load when a plan adds or changes SQL.

- **Decide query plans while planning.** Settle the access path yourself with
  the engine's plan output (`EXPLAIN QUERY PLAN` or the equivalent) on a small
  fixture. The plan shape decides, not timings, and it takes seconds.
- Without statistics a planner may pick a prefix index: pin an existing index
  before adding a new one.
- Record the query, its index, and the expected plan line in the backend
  design.
- Implementation measures only the chosen variant, once, at production scale,
  and keeps that as an opt-in regression test that also asserts the plan line.
- Never benchmark rejected variants at scale. A multi-variant large benchmark
  matrix needs a written reason.
- Plan review checks performance budgets against the real query shapes and
  index coverage, batch sizes, contention, cache invalidation, request storms,
  pagination, and virtualization geometry.

## 2. UI work: demos, screenshots, appearance

Load for new screens, a new look, or UI merges.

- **Start from an approved demo.** Build a static demo on the product's real
  tokens and assets and get the user's OK before dispatch. The demo is the
  reference that review screenshots are compared against. Never give a page
  its own palette.
- **Appearance matrix.** If the product has user-tunable appearance (themes,
  wallpaper, transparency), shoot every combination that changes contrast and
  record the measured contrast.
- **Screenshots at merge.** Green tests do not prove the screen matches the
  design. With one reusable screenshot script kept in the repository, take
  headless screenshots of each affected screen at a wide and a narrow width;
  compare them side by side with the approved demo; review alignment,
  overlap, and duplicate controls (check visibility: kept-alive hidden views
  make locators ambiguous); list each mismatch as a finding; show the key
  ones to the user.
- Executors skip screenshots in multi-lane rounds unless the lane is visual.

## 3. Compiled code: build lock, warm builds, memory

Load for compile-heavy repositories or many parallel lanes.

- **Build lock.** Compile-heavy commands go through the repository's build
  lock and watchdog, with build parallelism capped through the environment.
  Memory and CPU limits belong to the lock (compile slots, a free-memory gate,
  capped build jobs and test workers), so lanes that only edit or run light
  tests never wait.
- **Lock changes need a restart.** A process already waiting on the lock keeps
  the old slot list after the lock script changes. Stop it while it is only
  waiting (no compiler child) so the executor reruns the command.
- **Warm build directories.** A new worktree takes over the warm build
  directory of the branch it starts from (hand-over only; two worktrees never
  alternate on one directory), so no task compiles every dependency from
  scratch.
- **Shared dependency folders.** Share heavy dependency folders by link, and
  remove worktrees only with a method that cannot follow those links.
- **Memory watchdog.** Respect the user's cap on parallel executors and check
  free memory first. Keep a background watch that stops new dispatches and
  drops back to the safe cap when free memory falls below a floor or the host
  reaps processes. After a reap, inspect each worktree before re-dispatching
  and kill orphans.
- **Completion watcher.** While any executor runs, keep one lightweight
  background check that exits when a run finishes (its output gains the exit
  marker) or free memory falls below the floor, so a finished lane is refilled
  within minutes. Restart it in the same turn you dispatch or resume a run. If
  the host stops the watcher, check memory and runs by hand at once, then ask
  the user once whether you may restart it after such stops; with that
  standing permission, restart it immediately and say so.
- A lane that edits compiled code still runs that package's own tests: they
  are cheap compared with a full build-and-test cycle and catch compile
  errors before integration.

## 4. Recovering lost executor work from session logs

Load when a worktree is lost or an executor died without a snapshot.

1. Rebuild the worktree at the old base commit.
2. Replay the executor's recorded edit payloads (for example `apply_patch`
   bodies in the CLI's session rollout log), in order, skipping calls that
   failed.
3. Patches the executor generated at run time (scripts that wrote files)
   cannot be replayed statically; list them as gaps.
4. Commit what replays as a WIP commit on the task branch.
5. Hand the gap list to the next executor together with the spec and the
   rulings that changed since the original dispatch.

Some CLIs keep tool output in their own session logs: search there before
re-measuring anything.
