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
