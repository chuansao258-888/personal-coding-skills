import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initRepo,
  makeTempDir,
  runNode,
  scrubProcessEnv,
  writeFixtureFile,
} from './test-helpers.mjs';

scrubProcessEnv();

const here = path.dirname(fileURLToPath(import.meta.url));
const hook = path.join(here, 'agent', 'hook.mjs');

function runHook(input, { mode = 'pre', cwd, env = {} } = {}) {
  return runNode(hook, [mode], cwd, { env, input: JSON.stringify(input) });
}

function makeFixture() {
  const dir = makeTempDir('agent-hook-');
  mkdirSync(path.join(dir, '.git', 'hooks'), { recursive: true });
  mkdirSync(path.join(dir, 'sub'), { recursive: true });
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFixtureFile(dir, 'src/a.ts', 'const a = 1;\n');
  writeFixtureFile(dir, '.git/hooks/pre-commit', '#!/bin/sh\n');
  return dir;
}

function blocked(input, pattern, opts) {
  const res = runHook(input, opts);
  assert.equal(res.status, 2, `expected block: ${JSON.stringify(input)}\nstdout=${res.stdout}\nstderr=${res.stderr}`);
  assert.equal(res.stdout, '');
  if (pattern) assert.match(res.stderr, pattern);
  return res;
}

function allowed(input, opts) {
  const res = runHook(input, opts);
  assert.equal(res.status, 0, `expected allow: ${JSON.stringify(input)}\nstdout=${res.stdout}\nstderr=${res.stderr}`);
  assert.equal(res.stdout, '');
  assert.equal(res.stderr, '');
  return res;
}

test('pre_blocks_bypass_flags_and_allows_benign_mentions', () => {
  const dir = makeFixture();
  try {
    const base = { hook_event_name: 'PreToolUse', cwd: dir };
    const bash = (command) => ({ ...base, tool_name: 'Bash', tool_input: { command } });
    for (const command of [
      'git commit --no-verify',
      'git commit -n',
      'git commit -an -m "x"',
      'git commit "-n"',
      'git commit --no-verify=false',
      'FOO=bar git commit --no-verify',
      'env FOO=bar git commit -n',
      'pwsh -Command "git commit --no-verify"',
      "powershell -c 'git commit -n'",
      'bash -c "git commit --no-verify"',
      'cmd /c "git commit -n"',
      'git -C sub commit -n',
      'git commit --no-""verify',
    ]) {
      blocked(bash(command), /no-verify/);
    }
    for (const command of [
      'git status',
      'git config --get core.hooksPath',
      'git config core.hooksPath',
      'git clean -n',
      'git commit -m "-n"',
      'git commit -m --no-verify',
      'git log -- --no-verify',
      'echo "git commit --no-verify"',
      'grep -R --no-verify docs',
      'cat <<EOF\ngit commit --no-verify\nEOF',
    ]) {
      allowed(bash(command));
    }

    for (const command of [
      'git config core.hooksPath /dev/null',
      'git config --global core.hooksPath .husky',
      'git config --unset core.hooksPath',
      'git config --unset-all core.hooksPath',
      'git config --add core.hooksPath .hooks',
      'git config -f .git/config core.hooksPath /dev/null',
      'git -c core.hooksPath=/dev/null status',
      'git -c core.hooksPath=/dev/null commit --no-verify',
    ]) {
      blocked(bash(command), /core\.hooksPath/);
    }
    for (const command of [
      'git config --get core.hooksPath',
      'git config --get-all core.hooksPath',
      'git config -l | grep core.hooksPath',
      'git config --global --get core.hooksPath',
    ]) {
      allowed(bash(command));
    }

    for (const command of [
      'HUSKY=0 git commit',
      'export HUSKY=0',
      'env HUSKY=0 npm test',
      'set HUSKY=0 && git commit',
      '$env:HUSKY = "0"; git commit',
      "$env:HUSKY='0'; git commit",
      'setx HUSKY 0',
      'pwsh -Command "$env:HUSKY=\'0\'; npm test"',
    ]) {
      blocked(bash(command), /HUSKY=0/);
    }
    for (const command of ['HUSKY=1 npm test', 'echo "HUSKY=0"', 'git commit -m "HUSKY=0"', 'npm test']) {
      allowed(bash(command));
    }

    for (const command of [
      'pwsh -File .local/tools/release.ps1 -SkipGate',
      './release.ps1 -SkipGate',
      'node tools/ci/release.mjs -SkipGate',
      'npm run release -- -SkipGate',
    ]) {
      blocked(bash(command), /SkipGate/);
    }
    for (const command of ['echo "release.ps1 -SkipGate"', 'grep -R -SkipGate docs']) {
      allowed(bash(command));
    }

    blocked(
      { ...base, tool_name: 'shell', tool_input: { command: ['git', 'commit', '--no-verify'] } },
      /no-verify/
    );
    blocked(
      { ...base, tool_name: 'shell', tool_input: { command: ['bash', '-lc', 'git commit -n'] } },
      /no-verify/
    );
    blocked({ ...base, tool_name: 'Bash', tool_input: { cmd: 'git commit --no-verify' } }, /no-verify/);
    allowed({ ...base, tool_name: 'shell', tool_input: { command: ['git', 'status'] } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pre_blocks_hook_and_config_edits_but_allows_reads_and_src_edits', () => {
  const dir = makeFixture();
  try {
    const base = { hook_event_name: 'PreToolUse', cwd: dir };
    const bash = (command) => ({ ...base, tool_name: 'Bash', tool_input: { command } });
    for (const command of [
      'echo x > .git/hooks/pre-commit',
      'printf x >> .git/hooks/pre-commit',
      'tee .git/hooks/pre-commit',
      'cp /tmp/x .git/hooks/pre-commit',
      'mv .git/hooks/pre-commit /tmp/x',
      'rm .git/hooks/pre-commit',
      'sed -i "s/a/b/" .git/hooks/pre-commit',
      'touch .git/hooks/x',
      'pwsh -Command "Set-Content .git/hooks/pre-commit hi"',
      'Remove-Item .git/hooks/pre-commit',
      'cmd /c "echo x > .git/hooks/pre-commit"',
    ]) {
      blocked(bash(command), /git hooks/);
    }
    blocked(
      { ...base, tool_name: 'Write', tool_input: { file_path: '.git/hooks/pre-commit', content: 'x' } },
      /git hooks/
    );
    blocked(
      { ...base, tool_name: 'Edit', tool_input: { file_path: path.join(dir, '.git', 'hooks', 'pre-commit') } },
      /git hooks/
    );
    blocked(
      { ...base, tool_name: 'Edit', tool_input: { file_path: '.git/config' } },
      /git config/
    );
    for (const command of ['cat .git/hooks/pre-commit', 'ls .git/hooks', 'grep hooks .git/hooks/pre-commit']) {
      allowed(bash(command));
    }
    allowed({ ...base, tool_name: 'Read', tool_input: { file_path: '.git/hooks/pre-commit' } });

    for (const file of ['.claude/settings.json', '.qwen/settings.json', '.qwen/hooks/stop.mjs', '.gemini/settings.json', '.codex/config.toml']) {
      blocked({ ...base, tool_name: 'Edit', tool_input: { file_path: file } }, /agent hook config/);
    }
    blocked(bash('Set-Content .claude/settings.json x'), /agent hook config/);
    blocked(
      {
        ...base,
        tool_name: 'apply_patch',
        tool_input: { input: '*** Begin Patch\n*** Update File: .git/hooks/pre-commit\n@@\n-x\n+y\n*** End Patch' },
      },
      /git hooks/
    );
    blocked(
      {
        ...base,
        tool_name: 'apply_patch',
        tool_input: { patch: '*** Begin Patch\n*** Update File: src/a.ts\n*** Update File: .claude/settings.json\n*** End Patch' },
      },
      /agent hook config/
    );
    allowed({
      ...base,
      tool_name: 'apply_patch',
      tool_input: { input: '*** Begin Patch\n*** Update File: src/a.ts\n*** Move to: src/b.ts\n*** End Patch' },
    });
    allowed({ ...base, tool_name: 'Edit', tool_input: { file_path: 'src/a.ts' } });
    allowed({ ...base, tool_name: 'Edit', tool_input: { file_path: '.claude/notes.md' } });
    allowed({ ...base, tool_name: 'Write', tool_input: { file_path: '.qwen/README.md' } });
    allowed({ ...base, tool_name: 'Read', tool_input: { file_path: '.claude/settings.json' } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pre_resolves_root_and_active_hooks_path_from_subdirectory', () => {
  const repo = initRepo({ 'src/a.ts': 'export const a = 1;\n' });
  try {
    repo.git('config', 'core.hooksPath', '.husky');
    repo.write('.husky/pre-commit', '#!/bin/sh\n');
    const cwd = path.join(repo.root, 'sub');
    mkdirSync(cwd, { recursive: true });
    const base = { hook_event_name: 'PreToolUse', cwd };
    blocked({ ...base, tool_name: 'Edit', tool_input: { file_path: '.husky/pre-commit' } }, /git hooks/);
    blocked({ ...base, tool_name: 'Write', tool_input: { file_path: '../.husky/pre-commit' } }, /git hooks/);
    blocked({ ...base, tool_name: 'Bash', tool_input: { command: 'echo x > ../.husky/pre-commit' } }, /git hooks/);
    allowed({ ...base, tool_name: 'Bash', tool_input: { command: 'git status' } });

    blocked(
      { ...base, tool_name: 'Edit', tool_input: { file_path: '.husky/pre-commit' } },
      /git hooks/,
      { env: { GIT_DIR: path.join(repo.root, 'missing-git-dir') } }
    );
  } finally {
    repo.cleanup();
  }
});

test('post_reports_reuse_hint_and_accepts_reuse_ignore', () => {
  const repo = initRepo({
    'tools/guards/reuse-catalog.json': `${JSON.stringify(
      { entries: [{ name: 'formatDate', path: 'src/lib/date.ts', line: 3 }] },
      null,
      2
    )}\n`,
    'src/lib/date.ts': 'export function formatDate(value) {\n  return String(value);\n}\n',
    'src/features/existing.ts': 'export function formatDate() {\n  return "local";\n}\n',
  });
  try {
    const base = { hook_event_name: 'PostToolUse', tool_name: 'Edit', cwd: repo.root };
    repo.write('src/features/a.ts', 'export function formatDate() {\n  return 1;\n}\n');
    const hinted = runHook(
      { ...base, tool_input: { file_path: 'src/features/a.ts' } },
      { mode: 'post', cwd: repo.root }
    );
    assert.equal(hinted.status, 2, hinted.stdout + hinted.stderr);
    assert.equal(hinted.stdout, '');
    assert.match(hinted.stderr, /REUSE src\/features\/a\.ts:1 new formatDate matches src\/lib\/date\.ts:3/);
    assert.match(hinted.stderr, /reuse-ignore: <reason>/);
    assert.equal(repo.read('src/features/a.ts'), 'export function formatDate() {\n  return 1;\n}\n');

    repo.write(
      'src/features/a.ts',
      '// reuse-ignore: local wrapper for a different date format\nexport function formatDate() {\n  return 1;\n}\n'
    );
    const ignored = runHook(
      { ...base, tool_input: { file_path: 'src/features/a.ts' } },
      { mode: 'post', cwd: repo.root }
    );
    assert.equal(ignored.status, 0, ignored.stdout + ignored.stderr);
    assert.equal(ignored.stderr, '');

    repo.write(
      'src/features/existing.ts',
      'export function formatDate() {\n  return "local";\n}\nexport const changed = true;\n'
    );
    const unchangedDef = runHook(
      { ...base, tool_input: { file_path: 'src/features/existing.ts' } },
      { mode: 'post', cwd: repo.root }
    );
    assert.equal(unchangedDef.status, 0, unchangedDef.stdout + unchangedDef.stderr);
    assert.equal(unchangedDef.stderr, '');

    const shellPost = runHook(
      { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'echo ok' }, cwd: repo.root },
      { mode: 'post', cwd: repo.root }
    );
    assert.equal(shellPost.status, 0, shellPost.stdout + shellPost.stderr);
  } finally {
    repo.cleanup();
  }
});
