import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  SAMPLE_RULES_TEXT,
  baselineText,
  initRepo,
  makeTempDir,
  runGit,
  sanitizedEnv,
  scrubProcessEnv,
  writeFixtureFile,
} from './test-helpers.mjs';

scrubProcessEnv();

const here = path.dirname(fileURLToPath(import.meta.url));
const template = (name) => readFileSync(path.join(here, name), 'utf8');
const RULES = 'tools/guards/gate-rules.json';
const BASELINE = 'tools/guards/foundation-baseline.json';

function installFixture() {
  return initRepo({
    'tools/guards/git-env.mjs': template('git-env.mjs'),
    'tools/guards/foundation-gate.mjs': template('foundation-gate.mjs'),
    'tools/guards/range.mjs': template('range.mjs'),
    'tools/guards/run-all.mjs': template('run-all.mjs'),
    'tools/guards/install-hooks.sh': template('install-hooks.sh'),
    'tools/guards/install-hooks.ps1': template('install-hooks.ps1'),
    'tools/guards/hooks/pre-commit': template('hooks/pre-commit'),
    'tools/guards/hooks/commit-msg': template('hooks/commit-msg'),
    'tools/guards/hooks/pre-merge-commit': template('hooks/pre-merge-commit'),
    [RULES]: SAMPLE_RULES_TEXT,
    [BASELINE]: baselineText({}),
    'src/a.ts': 'export const a = 1;\n',
  });
}

function hooksDir(repo) {
  return path.join(repo.root, '.git', 'hooks');
}

function backupCount(repo, name) {
  return readdirSync(hooksDir(repo)).filter((file) => file.startsWith(`${name}.backup`)).length;
}

function runShellInstaller(repo, cwd = repo.root) {
  return spawnSync('sh', [path.join(repo.root, 'tools', 'guards', 'install-hooks.sh')], {
    cwd,
    encoding: 'utf8',
    env: sanitizedEnv(),
  });
}

test('posix_installer_installs_hooks_backs_up_and_gates_commits', () => {
  const repo = installFixture();
  try {
    writeFixtureFile(repo.root, '.git/hooks/pre-commit', '#!/bin/sh\necho EXISTING_USER_HOOK\n');
    const installed = runShellInstaller(repo);
    assert.equal(installed.status, 0, installed.stdout + installed.stderr);
    assert.match(installed.stdout, /Installed pre-commit/);
    assert.match(installed.stdout, /Backed up existing pre-commit/);
    for (const name of ['pre-commit', 'commit-msg', 'pre-merge-commit']) {
      const content = readFileSync(path.join(hooksDir(repo), name), 'utf8');
      assert.match(content, /run-all\.mjs/);
      assert.ok(!content.includes('\r\n'), `${name} hook must use LF line endings`);
      if (process.platform !== 'win32') {
        assert.ok(statSync(path.join(hooksDir(repo), name)).mode & 0o111, `${name} must be executable`);
      }
    }
    const backups = backupCount(repo, 'pre-commit');
    assert.equal(backups, 1);
    const backupFile = readdirSync(hooksDir(repo)).find((file) => file.startsWith('pre-commit.backup'));
    assert.match(readFileSync(path.join(hooksDir(repo), backupFile), 'utf8'), /EXISTING_USER_HOOK/);

    const again = runShellInstaller(repo);
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.equal(backupCount(repo, 'pre-commit'), backups);

    repo.write('src/a.ts', 'console.log("bad");\nexport const a = 1;\n');
    repo.git('add', 'src/a.ts');
    const refused = runGit(repo.root, ['commit', '-q', '-m', 'feat: bad site']);
    assert.notEqual(refused.status, 0, refused.stdout + refused.stderr);
    assert.match(refused.stdout + refused.stderr, /GATE FAIL SAMPLE-01 src\/a\.ts/);

    repo.write('src/a.ts', 'export const a = 2;\n');
    repo.git('add', 'src/a.ts');
    const accepted = runGit(repo.root, ['commit', '-q', '-m', 'chore: fix site']);
    assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
    assert.match(repo.git('log', '-1', '--pretty=%s'), /chore: fix site/);

    repo.write('src/a.ts', 'console.log("new");\nexport const a = 1;\n');
    repo.write(
      BASELINE,
      baselineText({ 'SAMPLE-01': { 'src/a.ts': ['console.log("new");'] } })
    );
    repo.git('add', '-A');
    const unwaived = runGit(repo.root, ['commit', '-q', '-m', 'feat: grow baseline']);
    assert.notEqual(unwaived.status, 0, unwaived.stdout + unwaived.stderr);
    assert.match(unwaived.stdout + unwaived.stderr, /GATE FAIL WAIVER tools\/guards\/foundation-baseline\.json/);

    const waived = runGit(repo.root, [
      'commit',
      '-q',
      '-m',
      'feat: grow baseline\n\nGATE-WAIVER: user 2026-12-18 "allow migration site"',
    ]);
    assert.equal(waived.status, 0, waived.stdout + waived.stderr);
    assert.match(repo.git('log', '-1', '--pretty=%B'), /GATE-WAIVER: user 2026-12-18/);
  } finally {
    repo.cleanup();
  }
});

test('posix_installer_resolves_worktree_common_hooks_dir', () => {
  const repo = installFixture();
  const worktreeBase = makeTempDir('gate-worktree-');
  try {
    const worktree = path.join(worktreeBase, 'wt');
    repo.git('worktree', 'add', '-q', '-b', 'feat/wt', worktree);
    const res = spawnSync(
      'sh',
      [path.join(worktree, 'tools', 'guards', 'install-hooks.sh')],
      { cwd: worktree, encoding: 'utf8', env: sanitizedEnv() }
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const installed = readFileSync(path.join(hooksDir(repo), 'pre-commit'), 'utf8');
    assert.match(installed, /run-all\.mjs/);
  } finally {
    repo.cleanup();
    rmSync(worktreeBase, { recursive: true, force: true });
  }
});

test('powershell_installer_installs_lf_hooks', (t) => {
  const candidates = ['pwsh', 'powershell'];
  const shell = candidates.find(
    (name) => spawnSync(name, ['-NoProfile', '-Command', 'exit 0'], { encoding: 'utf8' }).status === 0
  );
  if (!shell) {
    t.skip('no PowerShell executable available');
    return;
  }
  const repo = installFixture();
  try {
    writeFixtureFile(repo.root, '.git/hooks/pre-commit', '#!/bin/sh\necho EXISTING_USER_HOOK\n');
    const res = spawnSync(
      shell,
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        path.join(repo.root, 'tools', 'guards', 'install-hooks.ps1'),
      ],
      { cwd: repo.root, encoding: 'utf8', env: sanitizedEnv() }
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /Installed pre-commit/);
    assert.equal(backupCount(repo, 'pre-commit'), 1);
    for (const name of ['pre-commit', 'commit-msg', 'pre-merge-commit']) {
      const content = readFileSync(path.join(hooksDir(repo), name), 'utf8');
      assert.match(content, /run-all\.mjs/);
      assert.ok(!content.includes('\r\n'), `${name} hook must use LF line endings`);
    }
  } finally {
    repo.cleanup();
  }
});
