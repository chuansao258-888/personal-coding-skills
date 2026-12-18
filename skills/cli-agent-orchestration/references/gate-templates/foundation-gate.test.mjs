import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SAMPLE_RULES_TEXT,
  baselineText,
  initRepo,
  runNode,
  scrubProcessEnv,
  writeFixtureFile,
} from './test-helpers.mjs';

scrubProcessEnv();

const here = path.dirname(fileURLToPath(import.meta.url));
const gate = path.join(here, 'foundation-gate.mjs');
const RULES = 'tools/guards/gate-rules.json';
const BASELINE = 'tools/guards/foundation-baseline.json';

function runGate(repo, args, env = {}) {
  return runNode(gate, args, repo.root, { env });
}

test('ratchet_fails_on_increase_entry_point_exempt_and_fix_passes', () => {
  const repo = initRepo({
    [RULES]: SAMPLE_RULES_TEXT,
    [BASELINE]: baselineText({
      'SAMPLE-01': { 'src/a.ts': ['console.log("one");'] },
    }),
    'src/a.ts': 'console.log("one");\n',
    'src/lib/log.ts': 'console.log("entry point may hold the pattern");\n',
  });
  try {
    const clean = runGate(repo, ['--check']);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    assert.match(clean.stdout, /GATE OK/);

    repo.write('src/a.ts', 'console.log("one");\nconsole.log("two");\n');
    const failed = runGate(repo, ['--check']);
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(failed.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts: baseline 1 → now 2/);
    assert.match(failed.stdout, /added site: console\.log\("two"\);/);
    assert.match(failed.stdout, /fix: entry point src\/lib\/log\.ts/);

    repo.write('src/a.ts', 'console.log("one");\n');
    const fixed = runGate(repo, ['--check']);
    assert.equal(fixed.status, 0, fixed.stdout + fixed.stderr);
    assert.match(fixed.stdout, /GATE OK/);
  } finally {
    repo.cleanup();
  }
});

test('write_baseline_shrinks_only_and_never_raises', () => {
  const repo = initRepo({
    [RULES]: SAMPLE_RULES_TEXT,
    'src/a.ts': 'console.log("one");\nconsole.log("two");\n',
  });
  try {
    const missing = runGate(repo, ['--check']);
    assert.notEqual(missing.status, 0, missing.stdout + missing.stderr);
    assert.match(missing.stderr, /baseline missing/);

    const written = runGate(repo, ['--write-baseline']);
    assert.equal(written.status, 0, written.stdout + written.stderr);
    const first = JSON.parse(repo.read(BASELINE));
    assert.deepEqual(first, {
      'SAMPLE-01': {
        'src/a.ts': ['console.log("one");', 'console.log("two");'],
      },
    });

    const refuse = runGate(repo, ['--write-baseline']);
    assert.equal(refuse.status, 1, refuse.stdout + refuse.stderr);
    assert.match(refuse.stderr, /GATE REFUSE: baseline already exists/);

    repo.write('src/a.ts', 'console.log("one");\n');
    const shrunk = runGate(repo, ['--shrink']);
    assert.equal(shrunk.status, 0, shrunk.stdout + shrunk.stderr);
    assert.match(shrunk.stdout, /GATE SHRINK SAMPLE-01 src\/a\.ts: baseline 2 → now 1/);
    assert.deepEqual(JSON.parse(repo.read(BASELINE)), {
      'SAMPLE-01': { 'src/a.ts': ['console.log("one");'] },
    });

    repo.write('src/a.ts', 'console.log("one");\nconsole.log("three");\n');
    const regrowth = runGate(repo, ['--check']);
    assert.equal(regrowth.status, 1, regrowth.stdout + regrowth.stderr);
  } finally {
    repo.cleanup();
  }
});

test('commit_msg_requires_user_words_and_waives_baseline_increase', () => {
  const repo = initRepo({
    [RULES]: SAMPLE_RULES_TEXT,
    [BASELINE]: baselineText({}),
    'src/a.ts': 'export const a = 1;\n',
  });
  try {
    repo.write('src/a.ts', 'console.log("new");\nexport const a = 1;\n');
    repo.git('add', 'src/a.ts');
    const staged = runGate(repo, ['--staged']);
    assert.equal(staged.status, 1, staged.stdout + staged.stderr);
    assert.match(staged.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts/);

    const preCommit = runGate(repo, ['--hook', 'pre-commit']);
    assert.equal(preCommit.status, 0, preCommit.stdout + preCommit.stderr);
    assert.match(preCommit.stdout, /GATE WARN SAMPLE-01 src\/a\.ts/);
    assert.match(preCommit.stdout, /commit-msg enforces failure/);

    const messagePath = path.join(repo.root, 'commit-msg.txt');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: add console\n');
    const unwaived = runGate(repo, ['--hook', 'commit-msg', messagePath]);
    assert.equal(unwaived.status, 1, unwaived.stdout + unwaived.stderr);
    assert.match(unwaived.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts/);

    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: add console\n\nGATE-WAIVER: user 2026-02-30 "bad date"\n');
    const badDate = runGate(repo, ['--hook', 'commit-msg', messagePath]);
    assert.equal(badDate.status, 1, badDate.stdout + badDate.stderr);

    writeFixtureFile(
      repo.root,
      'commit-msg.txt',
      'feat: add console\n\nGATE-WAIVER: user 2026-12-18 "keep this site for the migration"\n'
    );
    const waived = runGate(repo, ['--hook', 'commit-msg', messagePath]);
    assert.equal(waived.status, 0, waived.stdout + waived.stderr);
    assert.match(
      waived.stdout,
      /GATE WAIVER accepted \(1 finding\(s\)\): user 2026-12-18 "keep this site for the migration"/
    );

    repo.write(BASELINE, baselineText({ 'SAMPLE-01': { 'src/a.ts': ['console.log("new");'] } }));
    repo.git('add', BASELINE);
    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: grow baseline\n');
    const grown = runGate(repo, ['--hook', 'commit-msg', messagePath]);
    assert.equal(grown.status, 1, grown.stdout + grown.stderr);
    assert.match(grown.stdout, /GATE FAIL WAIVER tools\/guards\/foundation-baseline\.json/);

    writeFixtureFile(
      repo.root,
      'commit-msg.txt',
      'feat: grow baseline\n\nGATE-WAIVER: user 2026-12-18 "approved baseline update"\n'
    );
    const grownWaived = runGate(repo, ['--hook', 'commit-msg', messagePath]);
    assert.equal(grownWaived.status, 0, grownWaived.stdout + grownWaived.stderr);
  } finally {
    repo.cleanup();
  }
});

test('child_git_ignores_inherited_hook_git_env', () => {
  const repo = initRepo({
    [RULES]: SAMPLE_RULES_TEXT,
    [BASELINE]: baselineText({}),
    'src/a.ts': 'export const a = 1;\n',
  });
  const decoy = initRepo({ 'notes.txt': 'decoy\n' });
  try {
    repo.write('src/a.ts', 'console.log("staged in fixture");\nexport const a = 1;\n');
    repo.git('add', 'src/a.ts');
    const messagePath = path.join(repo.root, 'commit-msg.txt');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: stage violation\n');
    const res = runGate(repo, ['--hook', 'commit-msg', messagePath], {
      GIT_DIR: path.join(decoy.root, '.git'),
      GIT_INDEX_FILE: path.join(decoy.root, '.git', 'index'),
      GIT_WORK_TREE: decoy.root,
    });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts/);
  } finally {
    repo.cleanup();
    decoy.cleanup();
  }
});
