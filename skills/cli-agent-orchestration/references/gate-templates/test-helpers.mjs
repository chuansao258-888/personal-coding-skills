import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cleanHookEnv } from './git-env.mjs';

export function sanitizedEnv(extra = {}) {
  const env = cleanHookEnv(process.env, ['NODE_TEST_CONTEXT']);
  delete env.CI;
  delete env.GITHUB_ACTIONS;
  return { ...env, ...extra };
}

export function scrubProcessEnv() {
  for (const key of Object.keys(process.env)) {
    if (/^GIT_/i.test(key)) delete process.env[key];
  }
  delete process.env.CI;
  delete process.env.GITHUB_ACTIONS;
  delete process.env.GATE_WIP_SNAPSHOT;
}

export function writeFixtureFile(root, rel, content) {
  const full = path.join(root, ...rel.split('/'));
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, 'utf8');
  return full;
}

export function readFixtureFile(root, rel) {
  return readFileSync(path.join(root, ...rel.split('/')), 'utf8');
}

export function runGit(root, args, extraEnv = {}) {
  return spawnSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    env: sanitizedEnv(extraEnv),
  });
}

export function expectGit(root, args, extraEnv = {}) {
  const res = runGit(root, args, extraEnv);
  if (res.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${res.stdout}${res.stderr}`);
  }
  return res.stdout;
}

export function runNode(scriptPath, args, cwd, { env = {}, input } = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    encoding: 'utf8',
    env: sanitizedEnv(env),
    input,
  });
}

export function makeTempDir(prefix) {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

export function initRepo(files = {}, { branch = 'main' } = {}) {
  const root = makeTempDir('gate-fixture-');
  for (const [rel, content] of Object.entries(files)) writeFixtureFile(root, rel, content);
  expectGit(root, ['init', '-q', '-b', branch]);
  expectGit(root, ['config', 'user.name', 'gate test']);
  expectGit(root, ['config', 'user.email', 'gate-test@example.invalid']);
  expectGit(root, ['config', 'core.autocrlf', 'false']);
  expectGit(root, ['config', 'commit.gpgsign', 'false']);
  expectGit(root, ['add', '-A']);
  expectGit(root, ['commit', '-q', '-m', 'init']);
  return {
    root,
    write(rel, content) {
      return writeFixtureFile(root, rel, content);
    },
    read(rel) {
      return readFixtureFile(root, rel);
    },
    git(...args) {
      return expectGit(root, args);
    },
    commit(message) {
      expectGit(root, ['add', '-A']);
      expectGit(root, ['commit', '-q', '-m', message]);
    },
    head() {
      return expectGit(root, ['rev-parse', 'HEAD']).trim();
    },
    cleanup() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

export const SAMPLE_RULES = {
  rules: [
    {
      id: 'SAMPLE-01',
      include: ['src/**/*.ts'],
      exclude: ['**/*.test.ts'],
      entryPoints: ['src/lib/log.ts'],
      patterns: ['\\bconsole\\.(log|warn|error)\\s*\\('],
      fix: 'entry point src/lib/log.ts (log(level, message)): route logging through it; do not write a parallel helper',
    },
  ],
};

export const SAMPLE_RULES_TEXT = `${JSON.stringify(SAMPLE_RULES, null, 2)}\n`;

export function baselineText(value = {}) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function copyFile(source, targetRoot, rel) {
  writeFixtureFile(targetRoot, rel, readFileSync(source, 'utf8'));
}
