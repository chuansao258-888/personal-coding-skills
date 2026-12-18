import { spawnSync } from 'node:child_process';

// Git hooks export GIT_DIR, GIT_INDEX_FILE, GIT_WORK_TREE, and friends into
// every child process. A hook that starts a gate, a test runner, or a fixture
// repository must strip them, or a child `git -C <fixture>` still writes to the
// real repository.
export function cleanHookEnv(source = process.env, alsoRemove = []) {
  const remove = new Set(alsoRemove);
  const env = {};
  for (const [key, value] of Object.entries(source)) {
    if (/^GIT_/i.test(key) || remove.has(key)) continue;
    env[key] = value;
  }
  return env;
}

export function git(cwd, args, { encoding = 'utf8', timeout = 0 } = {}) {
  return spawnSync('git', ['-C', cwd, ...args], {
    encoding,
    env: cleanHookEnv(),
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    ...(timeout ? { timeout } : {}),
  });
}
