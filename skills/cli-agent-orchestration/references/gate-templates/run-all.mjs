#!/usr/bin/env node
// Gate orchestrator: staged (hooks), check (working tree), merge (full check
// against a base). Hand-off snapshots (`wip(` subject or GATE_WIP_SNAPSHOT=1)
// downgrade non-ratchet gates on lane branches only; the ratchet always blocks.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cleanHookEnv, git } from './git-env.mjs';

const USAGE =
  'node tools/guards/run-all.mjs [--staged | --check | --merge] [--base <sha>] [--commit-msg <file>]';
const FOUNDATION = 'tools/guards/foundation-gate.mjs';
const RANGE = 'tools/guards/range.mjs';

function findRepoRoot(startDir) {
  const res = git(startDir, ['rev-parse', '--show-toplevel']);
  if (res.status === 0 && res.stdout.trim()) return path.resolve(res.stdout.trim());
  return path.resolve(startDir);
}

function usageError(message) {
  console.error(`GATE FAIL: ${message}\nfix: run ${USAGE}`);
  process.exit(2);
}

function parseArgs(argv) {
  const flags = { staged: false, check: false, merge: false, base: null, commitMsg: null };
  const valueAt = (arg, i) => {
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) usageError(`missing value for ${arg}`);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--staged') flags.staged = true;
    else if (arg === '--check') flags.check = true;
    else if (arg === '--merge') flags.merge = true;
    else if (arg === '--base') {
      flags.base = valueAt(arg, i);
      i += 1;
    } else if (arg.startsWith('--base=')) {
      flags.base = arg.slice('--base='.length);
      if (!flags.base || flags.base.startsWith('--')) usageError('missing value for --base');
    } else if (arg === '--commit-msg') {
      flags.commitMsg = valueAt(arg, i);
      i += 1;
    } else {
      usageError(`unknown argument ${arg}`);
    }
  }
  if ([flags.staged, flags.check, flags.merge].filter(Boolean).length > 1) {
    usageError('choose one of --staged, --check, --merge');
  }
  if (flags.staged && flags.base) usageError('--base is only valid with --check or --merge');
  if (flags.commitMsg && !flags.staged) usageError('--commit-msg is only valid with --staged');
  return flags;
}

function isCi(env = process.env) {
  return env.CI === 'true' || env.CI === '1' || env.GITHUB_ACTIONS === 'true';
}

function currentBranch(root) {
  const res = git(root, ['symbolic-ref', '--short', 'HEAD']);
  return res.status === 0 ? res.stdout.trim() : '';
}

export function isProtectedBranch(branch) {
  return branch === 'main' || branch === 'master' || branch.startsWith('int/');
}

function verifyBase(root, base) {
  const res = git(root, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
  if (res.error || res.status !== 0 || !res.stdout.trim()) {
    usageError(`invalid --base ref ${JSON.stringify(base)}`);
  }
  return res.stdout.trim();
}

function resolveBase(root, flags, mode) {
  if (flags.base) return verifyBase(root, flags.base);
  if (mode === 'staged') return null;
  if (isCi()) usageError(`CI requires --base <sha> for --${mode}`);
  if (mode !== 'merge') return null;
  for (const branch of ['main', 'master']) {
    const mergeBase = git(root, ['merge-base', 'HEAD', branch]);
    if (mergeBase.status === 0 && mergeBase.stdout.trim()) return mergeBase.stdout.trim();
  }
  usageError('cannot determine local --merge base (merge-base HEAD main/master failed); pass --base <sha>');
  return null;
}

function commitSubject(msgFile) {
  try {
    const message = readFileSync(msgFile, 'utf8');
    const line = message.split(/\r?\n/).find((raw) => !raw.startsWith('#')) || '';
    return line.trim();
  } catch {
    return '';
  }
}

function isWipMode(root, flags) {
  if (!flags.staged) return false;
  const branch = currentBranch(root);
  if (!branch || isProtectedBranch(branch)) return false;
  if (flags.commitMsg) return /^wip\(/.test(commitSubject(flags.commitMsg));
  return process.env.GATE_WIP_SNAPSHOT === '1';
}

function wipWarning(name, reason) {
  console.log(`GATE WARN: wip( snapshot on lane branch; ${name} ${reason} (downgraded)`);
}

function runSubGate(root, name, script, args, { downgrade = false } = {}) {
  const full = path.join(root, script);
  if (!existsSync(full)) {
    if (downgrade) {
      wipWarning(name, 'missing');
      return 'downgraded';
    }
    console.error(
      `GATE FAIL: sub-gate ${name} missing (${script}); fix: restore ${script} (the gate is incomplete without it)`
    );
    return 'failed';
  }
  // A child test runner must not inherit NODE_TEST_CONTEXT, and no child gate
  // may inherit the hook's GIT_* variables (PK-012: fixture repos would write
  // to the real repository).
  const res = spawnSync(process.execPath, [full, ...args], {
    cwd: root,
    env: cleanHookEnv(process.env, ['NODE_TEST_CONTEXT']),
    encoding: 'utf8',
    timeout: 600000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.error || res.status !== 0) {
    if (downgrade) {
      wipWarning(name, 'failed');
      return 'downgraded';
    }
    const why = res.error ? `crashed: ${res.error.message}` : `failed (exit ${res.status})`;
    console.error(
      `GATE FAIL: sub-gate ${name} ${why}; fix: run node ${script} from the repository root`
    );
    return 'failed';
  }
  return 'ok';
}

function buildChecks(flags, mode, base) {
  if (mode === 'staged') {
    const foundationArgs = flags.commitMsg
      ? ['--hook', 'commit-msg', flags.commitMsg]
      : ['--hook', 'pre-commit'];
    const rangeArgs = ['--staged'];
    if (flags.commitMsg) rangeArgs.push('--commit-msg', flags.commitMsg);
    return [
      { name: 'foundation-gate', script: FOUNDATION, args: foundationArgs, ratchet: true },
      { name: 'range', script: RANGE, args: rangeArgs },
    ];
  }
  const checks = [];
  if (base) checks.push({ name: 'range', script: RANGE, args: ['--base', base] });
  checks.push({ name: 'foundation-gate', script: FOUNDATION, args: ['--check'], ratchet: true });
  return checks;
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  const root = findRepoRoot(process.cwd());
  const mode = flags.staged ? 'staged' : flags.merge ? 'merge' : 'check';
  const base = resolveBase(root, flags, mode);
  const wipMode = isWipMode(root, flags);
  const checks = buildChecks(flags, mode, base);
  let ok = true;
  let downgraded = 0;
  for (const check of checks) {
    const downgrade = wipMode && !check.ratchet;
    const result = runSubGate(root, check.name, check.script, check.args, { downgrade });
    if (result === 'failed') ok = false;
    else if (result === 'downgraded') downgraded += 1;
  }
  if (!ok) {
    console.error('GATE FAIL: run-all failed');
    process.exitCode = 1;
    return;
  }
  if (downgraded > 0) {
    console.log(`GATE WARN: wip( snapshot on lane branch; ${downgraded} check(s) downgraded`);
  }
  console.log('GATE OK');
}

const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  try {
    main();
  } catch (err) {
    console.error(`GATE FAIL: ${err.message}`);
    process.exitCode = 1;
  }
}
