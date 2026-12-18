#!/usr/bin/env node
// Installs or checks the shared agent hook registration in local agent config
// files. Preserves unrelated entries; refuses symlinked config paths.
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AGENTS = [
  {
    file: '.claude/settings.json',
    events: ['PreToolUse', 'PostToolUse'],
    pre: ['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit'],
    edit: ['Edit', 'Write', 'MultiEdit'],
  },
  {
    file: '.qwen/settings.json',
    events: ['PreToolUse', 'PostToolUse'],
    pre: ['Bash', 'PowerShell', 'Edit', 'Write', 'MultiEdit', 'run_shell_command', 'write_file', 'edit', 'replace'],
    edit: ['Edit', 'Write', 'MultiEdit', 'write_file', 'edit', 'replace'],
  },
  {
    file: '.qoder/settings.json',
    events: ['PreToolUse', 'PostToolUse'],
    pre: ['Bash', 'Edit', 'Write', 'run_in_terminal', 'create_file', 'edit_file', 'search_replace', 'delete_file'],
    edit: ['Edit', 'Write', 'create_file', 'edit_file', 'search_replace', 'delete_file'],
  },
  {
    file: '.codex/hooks.json',
    events: ['PreToolUse', 'PostToolUse'],
    pre: ['Bash', 'apply_patch'],
    edit: ['apply_patch'],
  },
  {
    file: '.gemini/settings.json',
    events: ['BeforeTool', 'AfterTool'],
    pre: ['run_shell_command', 'write_file', 'replace'],
    edit: ['write_file', 'replace'],
  },
];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const toSlash = (value) => value.replace(/\\/g, '/');
const lower = (value) => (process.platform === 'win32' ? value.toLowerCase() : value);
const samePath = (a, b) => lower(path.resolve(a)) === lower(path.resolve(b));
const commandFor = (entry, phase) => `node "${toSlash(entry)}" ${phase}`;
const matcherFor = (tools) => tools.join('|');

function fail(message) {
  const lines = String(message).split('\n').filter(Boolean);
  console.error(lines.map((line) => `agent-install: ${line}`).join('\n'));
  process.exitCode = 1;
}

function parseArgs(argv) {
  let root = process.cwd();
  let entry = path.join(path.dirname(fileURLToPath(import.meta.url)), 'hook.mjs');
  let mode = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`missing value for ${arg}`);
      return argv[++i];
    };
    if (arg === '--install' || arg === '--check') {
      if (mode) throw new Error('specify exactly one of --install or --check');
      mode = arg.slice(2);
    } else if (arg === '--root') root = next();
    else if (arg.startsWith('--root=')) root = arg.slice('--root='.length);
    else if (arg === '--entry') {
      const value = next();
      if (!path.isAbsolute(value)) throw new Error(`--entry must be an absolute path: ${value}`);
      entry = value;
    } else if (arg.startsWith('--entry=')) {
      const value = arg.slice('--entry='.length);
      if (!path.isAbsolute(value)) throw new Error(`--entry must be an absolute path: ${value}`);
      entry = value;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!mode) throw new Error('missing mode: use --install or --check');
  return { root: path.resolve(root), entry: path.resolve(entry), mode };
}

function assertTargets(root, entry) {
  if (!existsSync(root) || !lstatSync(root).isDirectory()) {
    throw new Error(`root directory does not exist: ${root}`);
  }
  if (!existsSync(path.join(root, '.git'))) {
    throw new Error(`root is not an existing git worktree (missing .git): ${root}`);
  }
  if (!existsSync(entry) || !lstatSync(entry).isFile()) {
    throw new Error(`entry hook file missing: ${entry}`);
  }
}

function referencesEntry(hook, entry) {
  if (!isObject(hook) || typeof hook.command !== 'string') return false;
  const haystack = lower(toSlash(hook.command));
  const needle = lower(toSlash(entry));
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    const next = haystack[index + needle.length];
    if (next === undefined || next === '"' || next === "'" || next === ' ' || next === '\t') return true;
    index = haystack.indexOf(needle, index + 1);
  }
  return false;
}

function parseManagedPhase(command, entry) {
  if (typeof command !== 'string') return null;
  const match = command.match(/^node\s+"([^"]+)"\s+(pre|post)$/) || command.match(/^node\s+(\S+)\s+(pre|post)$/);
  if (!match) return null;
  return samePath(match[1].replace(/\//g, path.sep), entry) ? match[2] : null;
}

function validateConfigShape(data, rel) {
  if (!isObject(data)) throw new Error(`${rel}: malformed config: top-level JSON must be an object`);
  if (data.hooks === undefined) return;
  if (!isObject(data.hooks)) throw new Error(`${rel}: malformed config: hooks must be an object`);
  for (const [event, groups] of Object.entries(data.hooks)) {
    if (!Array.isArray(groups)) throw new Error(`${rel}: malformed config: hooks.${event} must be an array`);
    groups.forEach((group, gi) => {
      if (!isObject(group)) throw new Error(`${rel}: malformed config: hooks.${event}[${gi}] must be an object`);
      if (!Array.isArray(group.hooks)) {
        throw new Error(`${rel}: malformed config: hooks.${event}[${gi}].hooks must be an array`);
      }
      group.hooks.forEach((hook, hi) => {
        if (!isObject(hook)) {
          throw new Error(`${rel}: malformed config: hooks.${event}[${gi}].hooks[${hi}] must be an object`);
        }
      });
    });
  }
}

function loadConfig(root, rel) {
  const full = path.join(root, ...rel.split('/'));
  let current = root;
  let finalStat = null;
  for (const part of rel.split('/')) {
    current = path.join(current, part);
    let stat;
    try {
      stat = lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') return { full, exists: false };
      throw new Error(`${rel}: ${error.message}`);
    }
    if (stat.isSymbolicLink()) throw new Error(`${rel}: refusing symlink config path: ${current}`);
    finalStat = stat;
  }
  if (!finalStat.isFile()) throw new Error(`${rel}: config path is not a regular file`);
  const raw = readFileSync(full, 'utf8');
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${rel}: malformed JSON: ${error.message}`);
  }
  validateConfigShape(data, rel);
  return { full, exists: true, raw, data };
}

function buildConfig(agent, data, entry) {
  const config = data;
  if (!isObject(config.hooks)) config.hooks = {};
  const hooks = config.hooks;
  for (const [event, groups] of Object.entries(hooks)) {
    const kept = [];
    for (const group of groups) {
      const remaining = group.hooks.filter((hook) => !referencesEntry(hook, entry));
      if (remaining.length === 0 && group.hooks.length !== 0) continue;
      kept.push(remaining.length === group.hooks.length ? group : { ...group, hooks: remaining });
    }
    hooks[event] = kept;
  }
  const [preEvent, postEvent] = agent.events;
  hooks[preEvent] = [
    ...(hooks[preEvent] || []),
    { matcher: matcherFor(agent.pre), hooks: [{ type: 'command', command: commandFor(entry, 'pre') }] },
  ];
  hooks[postEvent] = [
    ...(hooks[postEvent] || []),
    { matcher: matcherFor(agent.edit), hooks: [{ type: 'command', command: commandFor(entry, 'post') }] },
  ];
  return config;
}

function checkConfig(agent, entry, loaded) {
  const rel = agent.file;
  if (!loaded.exists) return [`${rel}: missing config (not installed)`];
  const errors = [];
  const data = loaded.data;
  const topFlags = [
    ['disableAllHooks', true],
    ['disabled', true],
    ['enabled', false],
    ['enableHooks', false],
    ['hooksEnabled', false],
  ];
  for (const [key, value] of topFlags) {
    if (data[key] === value) errors.push(`${rel}: disabled hooks: ${key} is ${JSON.stringify(value)}`);
  }
  if (isObject(data.hooksConfig)) {
    if (data.hooksConfig.enabled === false) errors.push(`${rel}: disabled hooks: hooksConfig.enabled is false`);
    if (data.hooksConfig.disabled === true) errors.push(`${rel}: disabled hooks: hooksConfig.disabled is true`);
    if (data.hooksConfig.disableAllHooks === true) errors.push(`${rel}: disabled hooks: hooksConfig.disableAllHooks is true`);
  }
  if (isObject(data.experimental)) {
    if (data.experimental.enableHooks === false) errors.push(`${rel}: disabled hooks: experimental.enableHooks is false`);
    if (data.experimental.hooks === false) errors.push(`${rel}: disabled hooks: experimental.hooks is false`);
  }
  const hooks = isObject(data.hooks) ? data.hooks : {};
  const references = [];
  for (const [event, groups] of Object.entries(hooks)) {
    groups.forEach((group, gi) => {
      if (group.enabled === false || group.disabled === true) {
        errors.push(`${rel}: disabled hook group in ${event}`);
      }
      group.hooks.forEach((hook, hi) => {
        if (hook.enabled === false || hook.disabled === true) {
          errors.push(`${rel}: disabled hook entry in ${event}`);
        }
        if (!referencesEntry(hook, entry)) return;
        references.push({ event, gi, hi, group, hook, phase: parseManagedPhase(hook.command, entry) });
      });
    });
  }
  const [preEvent, postEvent] = agent.events;
  const phases = [
    { name: 'pre', event: preEvent, matcher: matcherFor(agent.pre), command: commandFor(entry, 'pre') },
    { name: 'post', event: postEvent, matcher: matcherFor(agent.edit), command: commandFor(entry, 'post') },
  ];
  for (const phase of phases) {
    const matches = references.filter((ref) => ref.event === phase.event && ref.phase === phase.name);
    if (matches.length === 0) errors.push(`${rel}: missing ${phase.event} registration for ${phase.name}`);
    if (matches.length > 1) errors.push(`${rel}: duplicate ${phase.event} registrations (${matches.length})`);
    for (const ref of matches) {
      if (ref.hook.type !== 'command') errors.push(`${rel}: invalid ${phase.event} entry type`);
      if (ref.hook.command !== phase.command) errors.push(`${rel}: invalid ${phase.event} command: expected ${phase.command}`);
      if (ref.group.matcher !== phase.matcher) errors.push(`${rel}: invalid ${phase.event} matcher: expected ${phase.matcher}`);
    }
  }
  for (const ref of references) {
    const expected = ref.event === preEvent ? 'pre' : ref.event === postEvent ? 'post' : null;
    if (!expected) errors.push(`${rel}: invalid managed hook in ${ref.event}`);
    else if (ref.phase === null) errors.push(`${rel}: invalid managed entry in ${ref.event}`);
    else if (ref.phase !== expected) errors.push(`${rel}: misplaced ${ref.phase} hook in ${ref.event}`);
  }
  return errors;
}

function main(argv) {
  const { root, entry, mode } = parseArgs(argv);
  assertTargets(root, entry);
  const loadedConfigs = [];
  const malformed = [];
  for (const agent of AGENTS) {
    try {
      loadedConfigs.push({ agent, loaded: loadConfig(root, agent.file) });
    } catch (error) {
      malformed.push(error.message);
    }
  }
  if (malformed.length > 0) {
    fail(`malformed config, no files written:\n${malformed.join('\n')}`);
    return;
  }
  if (mode === 'check') {
    const errors = loadedConfigs.flatMap(({ agent, loaded }) => checkConfig(agent, entry, loaded));
    if (errors.length > 0) {
      fail(errors.join('\n'));
      return;
    }
    console.log(`agent-hooks check OK (${AGENTS.length} configs)`);
    return;
  }
  const plans = [];
  for (const { agent, loaded } of loadedConfigs) {
    const data = loaded.exists ? loaded.data : {};
    const next = buildConfig(agent, data, entry);
    const content = `${JSON.stringify(next, null, 2)}\n`;
    const changed = !loaded.exists || content !== loaded.raw;
    plans.push({ full: loaded.full, exists: loaded.exists, raw: loaded.raw, content, changed });
  }
  let changedCount = 0;
  for (const plan of plans) {
    if (!plan.changed) continue;
    mkdirSync(path.dirname(plan.full), { recursive: true });
    if (plan.exists) {
      const backup = `${plan.full}.bak`;
      writeFileSync(existsSync(backup) ? `${backup}.${Date.now()}` : backup, plan.raw, { flag: 'wx' });
    }
    writeFileSync(plan.full, plan.content, 'utf8');
    changedCount += 1;
  }
  console.log(`agent-hooks install OK (${changedCount} updated, ${plans.length} configs)`);
}

const isMain = process.argv[1] && samePath(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
  }
}
