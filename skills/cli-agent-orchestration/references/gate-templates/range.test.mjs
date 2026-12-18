import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  baselineText,
  initRepo,
  runNode,
  scrubProcessEnv,
  writeFixtureFile,
} from './test-helpers.mjs';

scrubProcessEnv();

const here = path.dirname(fileURLToPath(import.meta.url));
const range = path.join(here, 'range.mjs');
const BASELINE = 'tools/guards/foundation-baseline.json';
const ALLOWLIST = 'tests/unit/guards/allowlist.json';
const TEST_FILE = 'tests/unit/example.test.js';

function runRange(repo, args, env = {}) {
  return runNode(range, args, repo.root, { env });
}

test('trusted_base_flags_baseline_and_allowlist_growth_ignores_self_waiver', () => {
  const repo = initRepo({
    [BASELINE]: baselineText({}),
    [ALLOWLIST]: `${JSON.stringify([{ file: 'src/a.ts', reason: 'old' }], null, 2)}\n`,
    'src/a.ts': 'export const a = 1;\n',
  });
  try {
    const base = repo.head();
    const grown = {
      'SAMPLE-01': { 'src/a.ts': ['console.log("new");'] },
    };
    repo.write(BASELINE, baselineText(grown));
    repo.git('add', BASELINE);
    repo.git('commit', '-q', '-m', 'feat: grow baseline\n\nGATE-WAIVER: user 2026-12-18 "self-authorized"');
    const failed = runRange(repo, ['--base', base]);
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(failed.stdout, /GATE FAIL WAIVER tools\/guards\/foundation-baseline\.json/);
    assert.match(failed.stdout, /never accepts waivers from branch commits/);
    assert.doesNotMatch(failed.stdout, /GATE WAIVER accepted/);

    repo.write(BASELINE, baselineText({}));
    const restored = runRange(repo, ['--base', base]);
    assert.equal(restored.status, 0, restored.stdout + restored.stderr);
    assert.match(restored.stdout, /GATE OK/);

    repo.write(ALLOWLIST, `${JSON.stringify([{ file: 'src/b.ts', reason: 'new' }], null, 2)}\n`);
    const swapped = runRange(repo, ['--base', base]);
    assert.equal(swapped.status, 1, swapped.stdout + swapped.stderr);
    assert.match(swapped.stdout, /GATE FAIL WAIVER tests\/unit\/guards\/allowlist\.json/);

    repo.write(ALLOWLIST, `${JSON.stringify([], null, 2)}\n`);
    const shrunk = runRange(repo, ['--base', base]);
    assert.equal(shrunk.status, 0, shrunk.stdout + shrunk.stderr);
    assert.match(shrunk.stdout, /GATE OK/);
  } finally {
    repo.cleanup();
  }
});

test('trusted_base_flags_test_deletion_and_assertion_drop', () => {
  const original = [
    'import { expect, it } from "vitest";',
    'it("adds", () => { expect(1).toBe(1); expect(2).toBe(2); });',
    '',
  ].join('\n');
  const repo = initRepo({ [TEST_FILE]: original });
  try {
    const base = repo.head();
    repo.write(
      TEST_FILE,
      ['import { expect, it } from "vitest";', 'it("adds", () => { expect(1).toBe(1); });', ''].join('\n')
    );
    repo.commit('test: drop an assertion');
    const dropped = runRange(repo, ['--base', base]);
    assert.equal(dropped.status, 1, dropped.stdout + dropped.stderr);
    assert.match(dropped.stdout, /GATE FAIL G13 tests\/unit\/example\.test\.js/);
    assert.match(dropped.stdout, /assertion count dropped 2 → 1/);

    repo.write(TEST_FILE, original);
    repo.write(
      TEST_FILE,
      `${original}it.skip("later", () => { expect(3).toBe(3); });\n`
    );
    repo.commit('test: add skip');
    const skipped = runRange(repo, ['--base', base]);
    assert.equal(skipped.status, 1, skipped.stdout + skipped.stderr);
    assert.match(skipped.stdout, /skip\/todo\/ignore count increased 0 → 1/);

    repo.write(TEST_FILE, original);
    repo.commit('test: restore');
    const restored = runRange(repo, ['--base', base]);
    assert.equal(restored.status, 0, restored.stdout + restored.stderr);
    assert.match(restored.stdout, /GATE OK/);
  } finally {
    repo.cleanup();
  }

  const deleteRepo = initRepo({ [TEST_FILE]: original });
  try {
    const base = deleteRepo.head();
    deleteRepo.git('rm', '-q', TEST_FILE);
    deleteRepo.git('commit', '-q', '-m', 'test: delete');
    const deleted = runRange(deleteRepo, ['--base', base]);
    assert.equal(deleted.status, 1, deleted.stdout + deleted.stderr);
    assert.match(deleted.stdout, /test file deleted or renamed/);
    deleteRepo.write(TEST_FILE, original);
    deleteRepo.git('add', TEST_FILE);
    const restored = runRange(deleteRepo, ['--base', base]);
    assert.equal(restored.status, 0, restored.stdout + restored.stderr);
  } finally {
    deleteRepo.cleanup();
  }
});

test('staged_mode_waives_drops_with_user_words_but_not_only', () => {
  const original = [
    'it("adds", () => { expect(1).toBe(1); expect(2).toBe(2); });',
    '',
  ].join('\n');
  const repo = initRepo({ [TEST_FILE]: original });
  try {
    repo.write(TEST_FILE, 'it("adds", () => { expect(1).toBe(1); });\n');
    repo.git('add', TEST_FILE);
    const failed = runRange(repo, ['--staged']);
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(failed.stdout, /GATE FAIL G13/);
    assert.match(failed.stdout, /assertion count dropped 2 → 1/);

    const messagePath = path.join(repo.root, 'commit-msg.txt');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'test: reduce assertion\n');
    const noWaiver = runRange(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(noWaiver.status, 1, noWaiver.stdout + noWaiver.stderr);

    writeFixtureFile(
      repo.root,
      'commit-msg.txt',
      'test: reduce assertion\n\nGATE-WAIVER: user 2026-12-18 "temporary reduction"\n'
    );
    const waived = runRange(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(waived.status, 0, waived.stdout + waived.stderr);
    assert.match(
      waived.stdout,
      /GATE WAIVER accepted \(1 finding\(s\)\): user 2026-12-18 "temporary reduction"/
    );

    repo.write(
      TEST_FILE,
      'it.only("adds", () => { expect(1).toBe(1); expect(2).toBe(2); });\n'
    );
    repo.git('add', TEST_FILE);
    const only = runRange(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(only.status, 1, only.stdout + only.stderr);
    assert.match(only.stdout, /\.only\( always fails/);
    assert.doesNotMatch(only.stdout, /GATE WAIVER accepted/);

    repo.write(TEST_FILE, original);
    repo.git('add', TEST_FILE);
    const clean = runRange(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    assert.match(clean.stdout, /GATE OK/);
  } finally {
    repo.cleanup();
  }
});

test('child_git_ignores_inherited_hook_git_env', () => {
  const original = [
    'it("adds", () => { expect(1).toBe(1); expect(2).toBe(2); });',
    '',
  ].join('\n');
  const repo = initRepo({ [TEST_FILE]: original });
  const decoy = initRepo({ 'notes.txt': 'decoy\n' });
  try {
    const base = repo.head();
    repo.write(TEST_FILE, 'it("adds", () => { expect(1).toBe(1); });\n');
    const res = runRange(repo, ['--base', base], {
      GIT_DIR: path.join(decoy.root, '.git'),
      GIT_INDEX_FILE: path.join(decoy.root, '.git', 'index'),
      GIT_WORK_TREE: decoy.root,
    });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stdout, /GATE FAIL G13 .*assertion count dropped 2 → 1/);
  } finally {
    repo.cleanup();
    decoy.cleanup();
  }
});
