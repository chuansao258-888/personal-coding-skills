# Enforcement gates

Prompts that ask agents to "reuse existing code" fade in long contexts. Turn each foundation rule (`FOUND-01`–`FOUND-05` in the engineering standard) into a deterministic tool error whose text names the entry point to use. The agent that hits the error can then correct itself.

## Catalogue

| ID | Method | Typical tools | Runs at |
|---|---|---|---|
| G0 | Ratchet scanner: count rule sites per file against a baseline. An increase or a new file fails; decreases pass and shrink the baseline | small script with built-ins only; per-surface baselines | edit, commit, merge, release |
| G1 | Repository hooks: pre-commit (staged files), commit-msg (a baseline or allowlist increase needs a waiver line quoting the user and date), pre-merge-commit (full check) | git hooks installed into the common git dir, so every worktree shares them | commit, merge |
| G2 | Bypass block: refuse skip-verify flags, hook-path overrides, and edits of the hook directory. Inspect only command segments that invoke git or a file-changing command, so text that only mentions a flag passes | agent harness pre-tool hook | every agent command |
| G3 | Release gate: foundation checks run on every release, and no skip switch covers them | release script step | release |
| G4 | Navigational messages: each rule prints the entry point path and its usage. Before the entry point exists, the message names its planned home | all gates | — |
| G5 | Compile-time bans | Rust Clippy `disallowed-methods/-types/-macros` with `reason`, plus `#[expect]` only in the entry module; typed error enums; `tsc`/`mypy --strict` | build, lint |
| G6 | Error single source of truth: one error-code registry; constructors accept only its type; ban stringly errors and bare throws outside the base layer | type system + syntax-tree ban | build, lint |
| G7 | Syntax-tree restriction lint: native primitives such as raw buttons, fetch, confirm, or HTTP clients are banned in feature code, and each message names the replacement | ESLint `no-restricted-syntax`/`no-restricted-imports`, ast-grep rules, Ruff `TID251` | edit, commit |
| G8 | Architecture tests: dependency direction; feature-to-feature only through public entry points; infrastructure types (`*Client`, `*Repository`, workers) only in their owning module | dependency-cruiser, import-linter, ArchUnit, scan tests | commit, merge |
| G9 | Copy-paste detection limited to changed files; the stock clone count ratchets | jscpd, PMD CPD | commit, end of task |
| G10 | Generated reuse catalog (path, signature, first doc line) of shared exports. A stale catalog fails. One search command for agents | syntax-tree or regex export scan; BM25 search | commit; before writing helpers |
| G11 | Semantic duplicate check: new functions and components are compared with the catalog. An overlap above threshold fails and names the existing symbol. The only exemption is a reuse-ignore comment with a reason, ruled in review | BM25 or small embeddings; optional cheap classifier | end of task, commit |
| G12 | Agent runtime hooks: after each edit, run G0/G7 on that file (under a second) and feed errors back. At stop, run G9/G11 on the diff. Install the same hooks for every executor CLI that supports them | harness PostToolUse / Stop hooks | while editing |
| G13 | Test-weakening ratchet: focused-only tests always fail. New skips or ignores, or a drop in a file's assertion count, need a waiver | scan | commit |
| G14 | Contract drift: a producer change without its regenerated consumer types fails. The release regenerates and compares | scan + export test | commit, release |
| G15 | Append-only migrations: editing an existing migration or leaving a numbering gap fails | scan | commit |
| G16 | Dependency gate: a new dependency needs an exact pin and a reason line in the commit message | commit-msg | commit |
| G17 | Secrets and machine paths in staged text fail (`SEC-01`) | scan | commit |
| G18 | Paired documents change together (for example bilingual README or CHANGELOG) | scan | commit |
| G19 | A gate that crashes counts as a failure, never as a pass | all gates | — |
| G20 | Hand-off snapshot commits (`wip(`) on task branches run gates in warning mode. Integration merges are `--no-ff` or squash and run in failure mode | hooks | commit, merge |

## Rollout

1. **Freeze first.** Adopt G0–G3 with a baseline from today's tree, so only new code is blocked. Regenerate the baseline once after in-flight lanes that predate the freeze have merged.
2. **Name entry points.** The plan names one entry point per rule and the lanes that migrate stock sites. Each migrated rule moves to the strongest guard (G5/G7/G8).
3. **Close the loop for agents.** Add G10/G11 to the dispatch contract and G12 to every executor harness.
4. **Waivers.** Only the user grants waivers, with quoted words and a date. The orchestrator never raises a baseline on its own.

## How to adopt the templates

Runnable, dependency-free Node templates for G0, G1, G2, G12, G13, and G20 live in [gate-templates/](gate-templates/). They are a minimal starting point; keep language-specific guards (G5–G9) separate.

| Template | Covers | Role |
|---|---|---|
| [foundation-gate.mjs](gate-templates/foundation-gate.mjs) | G0, G1, G4 | Shrink-only ratchet baseline, per-rule entry points, `GATE-WAIVER` in commit-msg |
| [run-all.mjs](gate-templates/run-all.mjs) | G1, G19, G20 | `--staged`, `--check`, `--merge` modes; `wip(` downgrade on lane branches except the ratchet |
| [range.mjs](gate-templates/range.mjs) | G13, FOUND-03 | Trusted-base baseline/allowlist growth and test-weakening gate; never accepts self-authorized waivers |
| [hooks/](gate-templates/hooks/pre-commit) | G1 | `pre-commit`, `commit-msg`, and `pre-merge-commit` scripts installed into the common git dir |
| [install-hooks.ps1](gate-templates/install-hooks.ps1), [install-hooks.sh](gate-templates/install-hooks.sh) | G1 | Copy LF-normalized hooks with backups and executable verification |
| [agent/hook.mjs](gate-templates/agent/hook.mjs) | G2, G12 | Blocks `--no-verify`, `commit -n`, `hooksPath` overrides, and hook/config edits; forwards post-edit paths |
| [agent/edit.mjs](gate-templates/agent/edit.mjs) | G12, G10 | Post-edit reuse hint against `tools/guards/reuse-catalog.json` |
| [agent/install.mjs](gate-templates/agent/install.mjs) | G2, G12 | Registers the shared hook in local agent configs with `--install` / `--check` |
| [git-env.mjs](gate-templates/git-env.mjs) | PK-012 | Strips inherited `GIT_*` variables from child git and test processes |
| [gate-rules.example.json](gate-templates/gate-rules.example.json) | G0, G4 | Example rule config: include/exclude globs, patterns, entry points, fix message |

Adoption steps:

1. Copy the template scripts, `hooks/`, `agent/`, installers, `test-helpers.mjs`, and `*.test.mjs` files into the project's `tools/guards/` directory, preserving `hooks/` and `agent/` as subdirectories. Copy `gate-rules.example.json` to `tools/guards/gate-rules.json` and replace the sample rule with project rules; every rule needs a `fix` line naming its entry point (`FOUND-01`, `FOUND-04`).
2. Take the freeze baseline from today's tree: `node tools/guards/foundation-gate.mjs --write-baseline`, then commit `tools/guards/foundation-baseline.json`. Lower it later with `--shrink`; `--write-baseline` refuses to overwrite an existing baseline.
3. Install repository hooks with `pwsh -File tools/guards/install-hooks.ps1` or `sh tools/guards/install-hooks.sh`. Install agent hooks with `node tools/guards/agent/install.mjs --install --root .`, then verify with `--check`.
4. Prove the templates: `node --test tools/guards/*.test.mjs`. Each suite creates temp fixture repos, shows a violation exiting non-zero, then applies the fix and shows the pass; fixtures scrub inherited `GIT_*` variables (`PK-012`).
5. Waivers are commit-message only: `GATE-WAIVER: user YYYY-MM-DD "<user's words>"`. The hook may accept it for the staged commit; `range.mjs --base <sha>` re-checks against the trusted base and ignores every waiver. A `wip(` subject on a lane branch (or `GATE_WIP_SNAPSHOT=1` for pre-commit) downgrades non-ratchet staged gates to warnings; the ratchet still blocks.
6. Keep `tools/guards/reuse-catalog.json` entries as `{ "name", "path", "line" }` and document the inline exemption `// reuse-ignore: <reason>` for the post-edit hint.
7. Keep `git-env.mjs` next to every gate script: hooks export `GIT_DIR`, `GIT_INDEX_FILE`, and similar variables, and any child git or test process that creates or inspects a fixture repository must not inherit them.
