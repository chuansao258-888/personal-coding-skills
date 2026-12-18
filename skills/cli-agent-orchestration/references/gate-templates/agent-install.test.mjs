import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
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
const installer = path.join(here, 'agent', 'install.mjs');

function readJson(root, rel) {
  return JSON.parse(readFileSync(path.join(root, ...rel.split('/')), 'utf8'));
}

function runInstaller(root, mode) {
  return runNode(installer, [mode, '--root', root], root);
}

test('install_preserves_unrelated_config_is_idempotent_and_check_detects_tampering', () => {
  const repo = initRepo({ 'src/a.ts': 'export const a = 1;\n' });
  try {
    repo.write(
      '.claude/settings.json',
      `${JSON.stringify(
        {
          theme: 'dark',
          hooks: {
            PreToolUse: [
              { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo existing' }] },
            ],
          },
        },
        null,
        2
      )}\n`
    );
    const installed = runInstaller(repo.root, '--install');
    assert.equal(installed.status, 0, installed.stdout + installed.stderr);
    assert.match(installed.stdout, /agent-hooks install OK \(5 updated, 5 configs\)/);

    const claude = readJson(repo.root, '.claude/settings.json');
    assert.equal(claude.theme, 'dark');
    const preCommands = claude.hooks.PreToolUse.flatMap((group) => group.hooks.map((hook) => hook.command));
    assert.ok(preCommands.includes('echo existing'), preCommands.join('\n'));
    assert.ok(preCommands.some((command) => /" pre$/.test(command)), preCommands.join('\n'));
    const postCommands = claude.hooks.PostToolUse.flatMap((group) => group.hooks.map((hook) => hook.command));
    assert.ok(postCommands.some((command) => /" post$/.test(command)), postCommands.join('\n'));

    const again = runInstaller(repo.root, '--install');
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.match(again.stdout, /0 updated, 5 configs/);

    const checked = runInstaller(repo.root, '--check');
    assert.equal(checked.status, 0, checked.stdout + checked.stderr);
    assert.match(checked.stdout, /agent-hooks check OK \(5 configs\)/);

    repo.write('.claude/settings.json', `${JSON.stringify({ theme: 'dark', hooks: {} }, null, 2)}\n`);
    const missing = runInstaller(repo.root, '--check');
    assert.equal(missing.status, 1, missing.stdout + missing.stderr);
    assert.match(missing.stderr, /missing PreToolUse registration for pre/);
    const repaired = runInstaller(repo.root, '--install');
    assert.equal(repaired.status, 0, repaired.stdout + repaired.stderr);
    assert.equal(readJson(repo.root, '.claude/settings.json').theme, 'dark');
    assert.equal(runInstaller(repo.root, '--check').status, 0);

    const qwen = readJson(repo.root, '.qwen/settings.json');
    repo.write('.qwen/settings.json', `${JSON.stringify({ ...qwen, disableAllHooks: true }, null, 2)}\n`);
    const disabled = runInstaller(repo.root, '--check');
    assert.equal(disabled.status, 1, disabled.stdout + disabled.stderr);
    assert.match(disabled.stderr, /disabled hooks: disableAllHooks/);
    repo.write('.qwen/settings.json', `${JSON.stringify(qwen, null, 2)}\n`);
    assert.equal(runInstaller(repo.root, '--check').status, 0);

    const before = readFileSync(path.join(repo.root, '.claude', 'settings.json'), 'utf8');
    writeFixtureFile(repo.root, '.gemini/settings.json', '{bad');
    const malformed = runInstaller(repo.root, '--install');
    assert.equal(malformed.status, 1, malformed.stdout + malformed.stderr);
    assert.match(malformed.stderr, /malformed config, no files written/);
    assert.match(malformed.stderr, /\.gemini\/settings\.json: malformed JSON/);
    assert.equal(readFileSync(path.join(repo.root, '.claude', 'settings.json'), 'utf8'), before);
    writeFixtureFile(repo.root, '.gemini/settings.json', '{}\n');
    assert.equal(runInstaller(repo.root, '--install').status, 0);
    assert.equal(runInstaller(repo.root, '--check').status, 0);
  } finally {
    repo.cleanup();
  }
});

test('install_refuses_non_worktree_and_requires_existing_entry', () => {
  const notRepo = makeTempDir('agent-install-plain-');
  const repo = initRepo({ 'src/a.ts': 'export const a = 1;\n' });
  try {
    const outside = runInstaller(notRepo, '--install');
    assert.equal(outside.status, 1, outside.stdout + outside.stderr);
    assert.match(outside.stderr, /not an existing git worktree/);

    const missingEntry = runNode(
      installer,
      ['--install', '--root', repo.root, '--entry', path.join(repo.root, 'missing-hook.mjs')],
      repo.root
    );
    assert.equal(missingEntry.status, 1, missingEntry.stdout + missingEntry.stderr);
    assert.match(missingEntry.stderr, /entry hook file missing/);
  } finally {
    repo.cleanup();
    rmSync(notRepo, { recursive: true, force: true });
  }
});
