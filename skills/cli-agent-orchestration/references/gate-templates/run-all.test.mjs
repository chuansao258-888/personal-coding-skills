import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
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
const template = (name) => readFileSync(path.join(here, name), 'utf8');
const RULES = 'tools/guards/gate-rules.json';
const BASELINE = 'tools/guards/foundation-baseline.json';
const TEST_FILE = 'tests/unit/example.test.js';
const TEST_SOURCE = 'it("adds", () => { expect(1).toBe(1); expect(2).toBe(2); });\n';

function gateRepo(files = {}, options) {
  return initRepo(
    {
      'tools/guards/git-env.mjs': template('git-env.mjs'),
      'tools/guards/foundation-gate.mjs': template('foundation-gate.mjs'),
      'tools/guards/range.mjs': template('range.mjs'),
      'tools/guards/run-all.mjs': template('run-all.mjs'),
      [RULES]: SAMPLE_RULES_TEXT,
      [BASELINE]: baselineText({}),
      'src/a.ts': 'export const a = 1;\n',
      ...files,
    },
    options
  );
}

function runRunner(repo, args, env = {}) {
  return runNode(path.join(repo.root, 'tools', 'guards', 'run-all.mjs'), args, repo.root, { env });
}

test('staged_ratchet_blocks_and_user_waiver_passes', () => {
  const repo = gateRepo();
  try {
    repo.write('src/a.ts', 'console.log("new");\nexport const a = 1;\n');
    repo.git('add', 'src/a.ts');
    const messagePath = path.join(repo.root, 'commit-msg.txt');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: add log\n');
    const failed = runRunner(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(failed.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts/);
    assert.match(failed.stderr, /GATE FAIL: run-all failed/);

    writeFixtureFile(
      repo.root,
      'commit-msg.txt',
      'feat: add log\n\nGATE-WAIVER: user 2026-12-18 "temporary migration site"\n'
    );
    const waived = runRunner(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(waived.status, 0, waived.stdout + waived.stderr);
    assert.match(waived.stdout, /GATE WAIVER accepted/);
    assert.match(waived.stdout, /GATE OK/);

    repo.write('src/a.ts', 'export const a = 1;\n');
    repo.git('add', 'src/a.ts');
    const clean = runRunner(repo, ['--staged']);
    assert.equal(clean.status, 0, clean.stdout + clean.stderr);
    assert.match(clean.stdout, /GATE OK/);
  } finally {
    repo.cleanup();
  }
});

test('wip_snapshot_downgrades_non_ratchet_on_lane_but_never_ratchet', () => {
  const repo = gateRepo({ [TEST_FILE]: TEST_SOURCE }, { branch: 'feat/lane' });
  try {
    repo.write(TEST_FILE, 'it("adds", () => { expect(1).toBe(1); });\n');
    repo.git('add', TEST_FILE);
    const messagePath = path.join(repo.root, 'commit-msg.txt');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'wip(lane): snapshot\n');
    const wip = runRunner(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(wip.status, 0, wip.stdout + wip.stderr);
    assert.match(wip.stdout, /GATE WARN: wip\( snapshot on lane branch; range failed \(downgraded\)/);
    assert.match(wip.stdout, /1 check\(s\) downgraded/);
    assert.match(wip.stdout, /GATE OK/);

    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: normal commit\n');
    const strict = runRunner(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(strict.status, 1, strict.stdout + strict.stderr);
    assert.match(strict.stdout, /GATE FAIL G13/);

    const envWip = runRunner(repo, ['--staged'], { GATE_WIP_SNAPSHOT: '1' });
    assert.equal(envWip.status, 0, envWip.stdout + envWip.stderr);
    assert.match(envWip.stdout, /range failed \(downgraded\)/);

    repo.write(TEST_FILE, TEST_SOURCE);
    repo.git('add', TEST_FILE);
    repo.write('src/a.ts', 'console.log("lane violation");\nexport const a = 1;\n');
    repo.git('add', 'src/a.ts');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'wip(lane): snapshot ratchet\n');
    const ratchet = runRunner(repo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(ratchet.status, 1, ratchet.stdout + ratchet.stderr);
    assert.match(ratchet.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts/);
    assert.match(ratchet.stderr, /GATE FAIL: run-all failed/);
  } finally {
    repo.cleanup();
  }

  const mainRepo = gateRepo({ [TEST_FILE]: TEST_SOURCE });
  try {
    mainRepo.write(TEST_FILE, 'it("adds", () => { expect(1).toBe(1); });\n');
    mainRepo.git('add', TEST_FILE);
    const messagePath = path.join(mainRepo.root, 'commit-msg.txt');
    writeFixtureFile(mainRepo.root, 'commit-msg.txt', 'wip(main): snapshot\n');
    const protectedRes = runRunner(mainRepo, ['--staged', '--commit-msg', messagePath]);
    assert.equal(protectedRes.status, 1, protectedRes.stdout + protectedRes.stderr);
    assert.match(protectedRes.stdout, /GATE FAIL G13/);
    assert.doesNotMatch(protectedRes.stdout, /downgraded/);
  } finally {
    mainRepo.cleanup();
  }
});

test('check_and_merge_modes_run_range_and_foundation', () => {
  const repo = gateRepo();
  try {
    const base = repo.head();
    const grown = { 'SAMPLE-01': { 'src/a.ts': ['console.log("new");'] } };
    repo.write(BASELINE, baselineText(grown));
    repo.commit('feat: grow baseline');
    const check = runRunner(repo, ['--check', '--base', base]);
    assert.equal(check.status, 1, check.stdout + check.stderr);
    assert.match(check.stdout, /GATE FAIL WAIVER tools\/guards\/foundation-baseline\.json/);

    repo.write(BASELINE, baselineText({}));
    repo.commit('chore: restore baseline');
    const cleanCheck = runRunner(repo, ['--check', '--base', base]);
    assert.equal(cleanCheck.status, 0, cleanCheck.stdout + cleanCheck.stderr);
    assert.match(cleanCheck.stdout, /GATE OK/);

    repo.git('checkout', '-q', '-b', 'feat/lane');
    repo.write(BASELINE, baselineText(grown));
    repo.commit('feat: lane baseline growth');
    const merge = runRunner(repo, ['--merge']);
    assert.equal(merge.status, 1, merge.stdout + merge.stderr);
    assert.match(merge.stdout, /GATE FAIL WAIVER/);

    repo.write(BASELINE, baselineText({}));
    repo.commit('chore: restore lane baseline');
    const cleanMerge = runRunner(repo, ['--merge']);
    assert.equal(cleanMerge.status, 0, cleanMerge.stdout + cleanMerge.stderr);
    assert.match(cleanMerge.stdout, /GATE OK/);

    repo.write('src/a.ts', 'console.log("uncommitted");\nexport const a = 1;\n');
    const checkOnly = runRunner(repo, ['--check']);
    assert.equal(checkOnly.status, 1, checkOnly.stdout + checkOnly.stderr);
    assert.match(checkOnly.stdout, /GATE FAIL SAMPLE-01 src\/a\.ts/);
  } finally {
    repo.cleanup();
  }
});

test('ci_requires_base_and_missing_or_crashing_subgate_fails', () => {
  const repo = gateRepo();
  try {
    const base = repo.head();
    const ci = runRunner(repo, ['--check'], { CI: 'true' });
    assert.equal(ci.status, 2, ci.stdout + ci.stderr);
    assert.match(ci.stderr, /CI requires --base/);

    rmSync(path.join(repo.root, 'tools', 'guards', 'range.mjs'));
    const missing = runRunner(repo, ['--check', '--base', base]);
    assert.equal(missing.status, 1, missing.stdout + missing.stderr);
    assert.match(missing.stderr, /sub-gate range missing/);

    writeFixtureFile(repo.root, 'tools/guards/range.mjs', template('range.mjs'));
    writeFixtureFile(repo.root, 'tools/guards/foundation-gate.mjs', 'throw new Error("boom");\n');
    const crashed = runRunner(repo, ['--check', '--base', base]);
    assert.equal(crashed.status, 1, crashed.stdout + crashed.stderr);
    assert.match(crashed.stderr, /sub-gate foundation-gate failed/);
  } finally {
    repo.cleanup();
  }
});

test('staged_children_ignore_inherited_hook_git_env', () => {
  const repo = gateRepo();
  const decoy = initRepo({ 'notes.txt': 'decoy\n' });
  try {
    repo.write('src/a.ts', 'console.log("staged in fixture");\nexport const a = 1;\n');
    repo.git('add', 'src/a.ts');
    const messagePath = path.join(repo.root, 'commit-msg.txt');
    writeFixtureFile(repo.root, 'commit-msg.txt', 'feat: staged violation\n');
    const res = runRunner(repo, ['--staged', '--commit-msg', messagePath], {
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
