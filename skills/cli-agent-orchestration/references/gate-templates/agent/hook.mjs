#!/usr/bin/env node
// Shared agent harness hook (G2, G12). `pre` blocks gate bypasses
// (--no-verify, commit -n, hooksPath overrides, edits of git hooks or agent hook
// config); `post` forwards edited paths to the sibling reuse-hint checker.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from '../git-env.mjs';

const BLOCK = {
  noVerify: 'blocked: git --no-verify / -n is not allowed',
  hooks: 'blocked: modifying git hooks is not allowed',
  config: 'blocked: modifying git config / core.hooksPath is not allowed',
  coreHooks: 'blocked: modifying core.hooksPath is not allowed',
  husky: 'blocked: disabling hooks via HUSKY=0 is not allowed',
  skipGate: 'blocked: release -SkipGate is not allowed',
  agentConfig: 'blocked: modifying agent hook config is not allowed',
};

const AGENT_DIRS = new Set(['.claude', '.qwen', '.qoder', '.gemini', '.codex', '.agents', '.zcode', '.agent-workflow']);
const AGENT_CONFIG_NAMES = new Set([
  'settings.json',
  'settings.local.json',
  'hooks.json',
  'hooks.toml',
  'config.toml',
  'config.json',
  'settings.toml',
]);
const PATH_KEYS = new Set(['file_path', 'path', 'filePath', 'target_file']);
const ESCAPABLE = new Set([' ', '\t', '\n', '\r', '"', "'", '`', '$', ';', '&', '|', '<', '>', '(', ')', '{', '}', '[', ']', '*', '?', '~', '!', '#', '-']);
const PATH_FLAG = /^-(?:Path|LiteralPath|Destination|File|FilePath):(.+)$/i;

function buildContext(input) {
  const toolInput = input && typeof input.tool_input === 'object' && input.tool_input ? input.tool_input : {};
  const cwd = path.resolve(String(input?.cwd || toolInput.workdir || input?.workdir || process.cwd()));
  let root = cwd;
  let gitDir = path.join(cwd, '.git');
  let commonDir = gitDir;
  let hooksPath = path.join(gitDir, 'hooks');
  const top = git(cwd, ['rev-parse', '--show-toplevel']);
  if (top.status === 0 && String(top.stdout || '').trim()) {
    root = path.resolve(cwd, String(top.stdout).trim().split(/\r?\n/)[0]);
    const res = git(root, ['rev-parse', '--git-dir', '--git-common-dir', '--git-path', 'hooks']);
    if (res.status === 0) {
      const lines = String(res.stdout || '').split(/\r?\n/).map((line) => line.trim());
      if (lines.length >= 3) {
        gitDir = path.resolve(root, lines[0] || '.git');
        commonDir = path.resolve(root, lines[1] || '.git');
        hooksPath = path.resolve(root, lines[2] || '.git/hooks');
      }
    }
  }
  const hooksDirs = new Set(
    [
      path.join(root, '.git', 'hooks'),
      hooksPath,
      path.join(gitDir, 'hooks'),
      path.join(commonDir, 'hooks'),
    ].map((dir) => path.resolve(dir))
  );
  const cfg = git(root, ['config', '--get', 'core.hooksPath']);
  if (cfg.status === 0) {
    let hp = String(cfg.stdout || '').trim();
    if (hp) {
      if (hp === '~' || hp.startsWith('~/') || hp.startsWith('~\\')) hp = path.join(homedir(), hp.slice(1));
      hooksDirs.add(path.resolve(root, hp));
    }
  }
  const configFiles = new Set(
    [
      path.join(root, '.git', 'config'),
      path.join(gitDir, 'config'),
      path.join(commonDir, 'config'),
    ].map((file) => path.resolve(file))
  );
  return { cwd, root, hooksDirs, configFiles };
}

function keyOf(filePath) {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isWithin(child, parent) {
  const c = keyOf(child);
  const p = keyOf(parent);
  if (c === p) return true;
  const rel = path.relative(p, c);
  return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function isAgentHookConfig(abs) {
  const segs = abs.replace(/\\/g, '/').toLowerCase().split('/').filter(Boolean);
  for (let i = 0; i < segs.length; i += 1) {
    if (!AGENT_DIRS.has(segs[i])) continue;
    const rest = segs.slice(i + 1);
    if (rest.length === 0) continue;
    if (rest.includes('hooks') || AGENT_CONFIG_NAMES.has(rest[rest.length - 1])) return true;
  }
  return false;
}

function protectedTargetReason(abs, ctx) {
  for (const dir of ctx.hooksDirs) if (isWithin(abs, dir)) return BLOCK.hooks;
  for (const file of ctx.configFiles) if (keyOf(abs) === keyOf(file)) return BLOCK.config;
  if (isAgentHookConfig(abs)) return BLOCK.agentConfig;
  const forward = abs.replace(/\\/g, '/');
  if (/(^|\/)\.git\/(?:(?:modules|worktrees)\/[^/]+\/)?hooks(\/|$)/i.test(forward)) return BLOCK.hooks;
  return null;
}

function expandHome(value) {
  if (value === '~') return homedir();
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homedir(), value.slice(2));
  return value;
}

function pathCandidates(word, ctx, mode = 'both') {
  const raw = expandHome(String(word).trim());
  if (!raw) return [];
  if (path.isAbsolute(raw)) return [path.resolve(raw)];
  if (mode === 'root') return [path.resolve(ctx.root, raw)];
  if (mode === 'cwd') return [path.resolve(ctx.cwd, raw)];
  const fromCwd = path.resolve(ctx.cwd, raw);
  const fromRoot = path.resolve(ctx.root, raw);
  return keyOf(fromCwd) === keyOf(fromRoot) ? [fromCwd] : [fromCwd, fromRoot];
}

function protectedWordReason(word, ctx, mode = 'both') {
  if (!word) return null;
  let value = String(word).trim();
  if (!value || value === '-' || value === '--' || (value.startsWith('-') && !PATH_FLAG.test(value))) return null;
  const named = PATH_FLAG.exec(value);
  if (named) value = named[1];
  if (!value || value.startsWith('-')) return null;
  for (const candidate of pathCandidates(value, ctx, mode)) {
    const reason = protectedTargetReason(candidate, ctx);
    if (reason) return reason;
  }
  return null;
}

function readParen(input, open) {
  let depth = 1;
  let i = open + 1;
  let quote = '';
  while (i < input.length && depth > 0) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = '';
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === '\\' && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    i += 1;
  }
  return { inner: input.slice(open + 1, depth === 0 ? i - 1 : i), end: i };
}

function tokenizeShell(input) {
  const segments = [];
  const nested = [];
  let words = [];
  let redirs = [];
  let token = '';
  let hasToken = false;
  let expectingRedir = false;
  let redirOp = null;
  let heredocs = [];
  let i = 0;
  const n = input.length;
  const append = (ch) => {
    token += ch;
    hasToken = true;
  };
  const flushToken = () => {
    if (!hasToken) return;
    if (expectingRedir) {
      if (redirOp) redirs.push({ op: redirOp, target: token });
      if (redirOp && redirOp.startsWith('<<') && redirOp !== '<<<') {
        heredocs.push({ delim: token, strip: redirOp === '<<-' });
      }
      expectingRedir = false;
      redirOp = null;
    } else {
      words.push(token);
    }
    token = '';
    hasToken = false;
  };
  const flushSegment = () => {
    if (expectingRedir && !hasToken) {
      expectingRedir = false;
      redirOp = null;
    }
    flushToken();
    if (words.length || redirs.length) {
      segments.push({ words, redirs });
      words = [];
      redirs = [];
    }
  };
  const skipHeredocs = () => {
    for (const heredoc of heredocs) {
      while (i < n) {
        const nl = input.indexOf('\n', i);
        const end = nl === -1 ? n : nl;
        let line = input.slice(i, end);
        if (heredoc.strip) line = line.replace(/^\t+/, '');
        i = nl === -1 ? n : nl + 1;
        if (line === heredoc.delim) break;
      }
    }
    heredocs = [];
  };
  const beginRedir = (op) => {
    if (hasToken) {
      if (/^\d+$/.test(token)) {
        token = '';
        hasToken = false;
      } else {
        flushToken();
      }
    }
    redirOp = op;
    expectingRedir = true;
    i += op.length;
  };
  while (i < n) {
    const ch = input[i];
    if (ch === '\\' && input[i + 1] === '\n') {
      i += 2;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      flushToken();
      i += 1;
      continue;
    }
    if (ch === '\n') {
      flushSegment();
      i += 1;
      if (heredocs.length) skipHeredocs();
      continue;
    }
    if (ch === '#' && !hasToken) {
      while (i < n && input[i] !== '\n') i += 1;
      continue;
    }
    if (ch === ';') {
      flushSegment();
      i += 1;
      continue;
    }
    if (ch === '&') {
      if (input[i + 1] === '&') {
        flushSegment();
        i += 2;
        continue;
      }
      if (input[i + 1] === '>') {
        beginRedir(input[i + 2] === '>' ? '&>>' : '&>');
        continue;
      }
      flushSegment();
      i += 1;
      continue;
    }
    if (ch === '|') {
      flushSegment();
      i += input[i + 1] === '|' || input[i + 1] === '&' ? 2 : 1;
      continue;
    }
    if ((ch === '(' || ch === ')' || ch === '{' || ch === '}') && !hasToken) {
      flushSegment();
      i += 1;
      continue;
    }
    if (ch === '>' || ch === '<') {
      let op = ch;
      if (input[i + 1] === ch) op = ch === '>' ? '>>' : input[i + 2] === '-' ? '<<-' : '<<';
      else if (input[i + 1] === '|' || input[i + 1] === '&') op += input[i + 1];
      if (ch === '<' && op === '<<' && input[i + 2] === '<') op = '<<<';
      beginRedir(op);
      continue;
    }
    if (ch === "'") {
      i += 1;
      hasToken = true;
      while (i < n && input[i] !== "'") {
        append(input[i]);
        i += 1;
      }
      if (i < n) i += 1;
      continue;
    }
    if (ch === '"') {
      i += 1;
      hasToken = true;
      while (i < n && input[i] !== '"') {
        const inner = input[i];
        if (inner === '\\') {
          const next = input[i + 1];
          if (next === undefined) {
            append('\\');
            i += 1;
          } else if (next === '\n') {
            i += 2;
          } else if ('"$`\\'.includes(next)) {
            append(next);
            i += 2;
          } else {
            append('\\');
            i += 1;
          }
          continue;
        }
        if (inner === '$' && input[i + 1] === '(') {
          const r = readParen(input, i + 1);
          nested.push(r.inner);
          i = r.end;
          continue;
        }
        append(inner);
        i += 1;
      }
      if (i < n) i += 1;
      continue;
    }
    if (ch === '$' && input[i + 1] === '(') {
      const r = readParen(input, i + 1);
      nested.push(r.inner);
      i = r.end;
      continue;
    }
    if (ch === '`') {
      let j = i + 1;
      while (j < n && input[j] !== '`') {
        if (input[j] === '\\') j += 1;
        j += 1;
      }
      if (j < n) {
        nested.push(input.slice(i + 1, j));
        i = j + 1;
        continue;
      }
      append('`');
      i += 1;
      continue;
    }
    if (ch === '\\') {
      const next = input[i + 1];
      if (next === undefined) {
        append('\\');
        i += 1;
        continue;
      }
      if (ESCAPABLE.has(next)) {
        append(next);
        i += 2;
        continue;
      }
      append('\\');
      i += 1;
      continue;
    }
    append(ch);
    i += 1;
  }
  flushSegment();
  return { segments, nested };
}

function baseCmd(word) {
  return path.basename(String(word || '').replace(/\\/g, '/')).toLowerCase().replace(/\.exe$/, '');
}

function envAssignmentReason(name, value) {
  const key = String(name).toUpperCase();
  const val = String(value).trim().replace(/^['"]|['"]$/g, '');
  if (key === 'HUSKY' && val === '0') return BLOCK.husky;
  if (/^GIT_CONFIG_KEY_\d+$/.test(key) && val.toLowerCase() === 'core.hookspath') return BLOCK.coreHooks;
  if (key === 'GIT_CONFIG_PARAMETERS' && /core\.hookspath/i.test(val)) return BLOCK.coreHooks;
  return null;
}

function checkAssignmentToken(token) {
  const basic = String(token).match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s);
  if (basic) return envAssignmentReason(basic[1], basic[2]);
  const ps = String(token).match(/^\$env:([A-Za-z_][A-Za-z0-9_]*)=(.*)$/i);
  if (ps) return envAssignmentReason(ps[1], ps[2]);
  return null;
}

function consumeEnvPrefix(words) {
  let i = 0;
  while (i < words.length) {
    const word = words[i];
    const basic = word.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s);
    if (basic) {
      const reason = envAssignmentReason(basic[1], basic[2]);
      if (reason) return { reason, next: i };
      i += 1;
      continue;
    }
    const ps = word.match(/^\$env:([A-Za-z_][A-Za-z0-9_]*)$/i);
    if (ps && words[i + 1] === '=' && words[i + 2] !== undefined) {
      const reason = envAssignmentReason(ps[1], words[i + 2]);
      if (reason) return { reason, next: i };
      i += 3;
      continue;
    }
    const psEq = word.match(/^\$env:([A-Za-z_][A-Za-z0-9_]*)=(.*)$/i);
    if (psEq) {
      const reason = envAssignmentReason(psEq[1], psEq[2]);
      if (reason) return { reason, next: i };
      i += 1;
      continue;
    }
    break;
  }
  return { reason: null, next: i };
}

function isLauncher(word) {
  return new Set([
    'pwsh', 'powershell', 'cmd', 'bash', 'sh', 'zsh', 'dash', 'ksh', 'mksh', 'env', 'sudo', 'doas',
    'command', 'exec', 'time', 'nohup', 'winpty', 'call', 'npm', 'npx', 'pnpm', 'yarn', 'node', 'deno', 'bun',
  ]).has(baseCmd(word));
}

function isReleaseToken(word) {
  return /^release(?:\.(?:ps1|mjs|js|sh|cmd|bat))?$/i.test(baseCmd(word));
}

function checkRelease(words) {
  if (!words.some((word) => /^[-/]skipgate(?::|=|$)/i.test(word))) return null;
  if (isReleaseToken(words[0])) return BLOCK.skipGate;
  if (!isLauncher(words[0])) return null;
  return words.slice(1).some(isReleaseToken) ? BLOCK.skipGate : null;
}

const WRITE_COMMANDS = new Set([
  'tee', 'touch', 'rm', 'rmdir', 'unlink', 'del', 'erase', 'rd', 'shred', 'remove-item',
  'clear-content', 'set-content', 'add-content', 'out-file', 'set-item', 'new-item', 'chmod',
  'chown', 'truncate', 'mv', 'move', 'move-item', 'ren', 'rename', 'rename-item', 'cp', 'copy',
  'copy-item', 'install', 'ln', 'patch',
]);

function nonFlagArgs(args) {
  const out = [];
  let skipNext = false;
  for (const arg of args) {
    if (skipNext) {
      skipNext = false;
      continue;
    }
    if (arg === '--') continue;
    if (PATH_FLAG.test(arg)) {
      out.push(arg);
      continue;
    }
    if (arg.startsWith('-')) {
      if (['-S', '--suffix', '-b', '--backup', '-t', '--target-directory', '-Destination'].includes(arg)) {
        skipNext = true;
      }
      continue;
    }
    out.push(arg);
  }
  return out;
}

function checkShellWriteCommand(words, ctx) {
  const cmd = baseCmd(words[0]);
  const args = words.slice(1);
  if (WRITE_COMMANDS.has(cmd)) {
    for (const arg of nonFlagArgs(args)) {
      const reason = protectedWordReason(arg, ctx, 'both');
      if (reason) return reason;
    }
    return null;
  }
  if (cmd === 'dd') {
    for (const arg of args) {
      const match = /^of=(.*)$/i.exec(arg);
      if (match) {
        const reason = protectedWordReason(match[1], ctx, 'both');
        if (reason) return reason;
      }
    }
    return null;
  }
  if (cmd === 'sed' || cmd === 'perl') {
    const inPlace = args.some((arg) => /^-[A-Za-z0-9]*i/.test(arg) || /^--in-place(?:=|$)/.test(arg));
    if (!inPlace) return null;
    for (const arg of nonFlagArgs(args)) {
      const reason = protectedWordReason(arg, ctx, 'both');
      if (reason) return reason;
    }
  }
  return null;
}

function analyzeGitConfig(args) {
  let i = 0;
  let actionRead = false;
  let actionWrite = false;
  const positional = [];
  while (i < args.length) {
    const arg = args[i];
    if (arg === '--') {
      positional.push(...args.slice(i + 1));
      break;
    }
    if (arg.startsWith('-') && arg !== '-') {
      if (['-f', '--file', '--type', '--default', '--comment', '--blob'].includes(arg)) {
        i += 2;
        continue;
      }
      if (/^--(?:file|type|default|comment|blob)=/.test(arg)) {
        i += 1;
        continue;
      }
      if (['--get', '--get-all', '--get-regexp', '--get-urlmatch', '--get-color', '--get-colorbool', '-l', '--list'].includes(arg)) {
        actionRead = true;
      }
      if (['--add', '--replace-all', '--unset', '--unset-all', '--set', '--rename-section', '--remove-section'].includes(arg)) {
        actionWrite = true;
      }
      i += 1;
      continue;
    }
    positional.push(arg);
    i += 1;
  }
  if (positional.length === 0) return null;
  const key = String(positional[0]).toLowerCase();
  if (key !== 'core.hookspath' && !key.startsWith('core.hookspath=')) return null;
  if (key.startsWith('core.hookspath=')) return BLOCK.coreHooks;
  if (actionRead && !actionWrite) return null;
  if (actionWrite) return BLOCK.coreHooks;
  return positional.length >= 2 ? BLOCK.coreHooks : null;
}

const LONG_OPT_ARG = new Set([
  '--message', '--file', '--reuse-message', '--reedit-message', '--template', '--author', '--date',
  '--cleanup', '--fixup', '--squash', '--trailer', '--pathspec-from-file', '--allow-empty-message',
]);
const SHORT_OPT_ARG = new Set(['m', 'F', 'C', 'c', 't']);

function analyzeGit(words) {
  let i = 0;
  while (i < words.length) {
    const arg = words[i];
    if (arg === '--') {
      i += 1;
      break;
    }
    if (arg.startsWith('-') && arg !== '-') {
      if (['-C', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--attr-source'].includes(arg)) {
        i += 2;
        continue;
      }
      if (['-c', '--config-env'].includes(arg)) {
        const value = words[i + 1] ?? '';
        if (/^core\.hookspath(?:=|$)/i.test(value)) return BLOCK.coreHooks;
        i += 2;
        continue;
      }
      if (/^-c/i.test(arg) && arg.length > 2 && /^core\.hookspath(?:=|$)/i.test(arg.slice(2))) {
        return BLOCK.coreHooks;
      }
      if (/^--config-env=/i.test(arg) && /^core\.hookspath=/i.test(arg.slice('--config-env='.length))) {
        return BLOCK.coreHooks;
      }
      if (/^--(?:git-dir|work-tree|namespace|super-prefix|attr-source)=/i.test(arg)) {
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }
    break;
  }
  if (i >= words.length) return null;
  const sub = String(words[i]).toLowerCase();
  const args = words.slice(i + 1);
  if (sub === 'config') return analyzeGitConfig(args);
  if (sub === 'commit') {
    for (let j = 0; j < args.length; j += 1) {
      const arg = args[j];
      if (arg === '--') break;
      if (arg === '--no-verify' || arg.startsWith('--no-verify=')) return BLOCK.noVerify;
      if (arg.startsWith('--')) {
        if (!arg.includes('=') && LONG_OPT_ARG.has(arg)) j += 1;
        continue;
      }
      if (arg.startsWith('-') && arg.length > 1) {
        const chars = arg.slice(1);
        for (let k = 0; k < chars.length; k += 1) {
          const flag = chars[k];
          if (flag === 'n') return BLOCK.noVerify;
          if (SHORT_OPT_ARG.has(flag)) {
            if (k === chars.length - 1) j += 1;
            break;
          }
        }
      }
    }
    return null;
  }
  const noVerifySubs = new Set(['merge', 'push', 'pull', 'rebase', 'cherry-pick', 'revert', 'am']);
  if (!noVerifySubs.has(sub)) return null;
  for (const arg of args) {
    if (arg === '--') break;
    if (arg === '--no-verify' || arg.startsWith('--no-verify=')) return BLOCK.noVerify;
  }
  return null;
}

function analyzeWords(words, ctx, depth) {
  if (!words || words.length === 0 || depth > 8) return null;
  const prefix = consumeEnvPrefix(words);
  if (prefix.reason) return prefix.reason;
  const arr = words.slice(prefix.next);
  if (arr.length === 0) return null;
  const cmd = baseCmd(arr[0]);
  const args = arr.slice(1);
  if (['export', 'declare', 'typeset', 'local', 'readonly'].includes(cmd)) {
    for (const arg of args) {
      if (arg === '--') continue;
      const reason = checkAssignmentToken(arg);
      if (reason) return reason;
    }
    return null;
  }
  if (cmd === 'set') {
    for (let j = 0; j < args.length; j += 1) {
      const reason = checkAssignmentToken(args[j]);
      if (reason) return reason;
      if (args[j].toUpperCase() === 'HUSKY' && args[j + 1] === '=' && String(args[j + 2] ?? '').replace(/^['"]|['"]$/g, '') === '0') {
        return BLOCK.husky;
      }
    }
    return null;
  }
  if (cmd === 'setx') {
    if (String(args[0] || '').toUpperCase() === 'HUSKY' && String(args[1] ?? '').replace(/^['"]|['"]$/g, '') === '0') {
      return BLOCK.husky;
    }
    return null;
  }
  const release = checkRelease(arr);
  if (release) return release;
  const writeReason = checkShellWriteCommand(arr, ctx);
  if (writeReason) return writeReason;
  if (cmd === 'env') {
    let j = 0;
    while (j < args.length) {
      const arg = args[j];
      if (arg === '--') {
        j += 1;
        break;
      }
      if (['-u', '--unset', '-C', '--chdir'].includes(arg)) {
        j += 2;
        continue;
      }
      if (arg.startsWith('-')) {
        j += 1;
        continue;
      }
      const reason = checkAssignmentToken(arg);
      if (reason) return reason;
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(arg)) {
        j += 1;
        continue;
      }
      break;
    }
    const rest = args.slice(j);
    return rest.length ? analyzeWords(rest, ctx, depth + 1) : null;
  }
  if (cmd === 'pwsh' || cmd === 'powershell') {
    for (let j = 0; j < args.length; j += 1) {
      const arg = args[j];
      if (/^-(?:c|co|com|comm|comma|comman|command)$/i.test(arg)) {
        return analyzeCommand(args.slice(j + 1).join(' '), ctx, depth + 1);
      }
      if (/^-(?:e|ec|enc|encodedcommand)$/i.test(arg) && args[j + 1]) {
        try {
          const decoded = Buffer.from(args[j + 1], 'base64').toString('utf16le');
          return analyzeCommand(decoded, ctx, depth + 1);
        } catch {
          return null;
        }
      }
    }
    return null;
  }
  if (cmd === 'cmd') {
    for (let j = 0; j < args.length; j += 1) {
      if (/^\/[ck]$/i.test(args[j])) return analyzeCommand(args.slice(j + 1).join(' '), ctx, depth + 1);
    }
    return null;
  }
  if (['bash', 'sh', 'zsh', 'dash', 'ksh', 'mksh'].includes(cmd)) {
    for (let j = 0; j < args.length; j += 1) {
      if (args[j] === '--') break;
      if (/^-[A-Za-z]*c[A-Za-z]*$/.test(args[j]) && args[j + 1] !== undefined) {
        return analyzeCommand(args[j + 1], ctx, depth + 1);
      }
    }
    return null;
  }
  if (cmd === 'sudo' || cmd === 'doas') {
    let j = 0;
    while (j < args.length) {
      const arg = args[j];
      if (arg === '--') {
        j += 1;
        break;
      }
      if (arg.startsWith('-')) {
        if (['-u', '-g', '-h', '-p', '-C', '-D', '-r', '-t', '-T', '-U', '-a'].includes(arg)) j += 2;
        else j += 1;
        continue;
      }
      break;
    }
    return j < args.length ? analyzeWords(args.slice(j), ctx, depth + 1) : null;
  }
  if (cmd === 'command') {
    let j = 0;
    while (j < args.length && args[j].startsWith('-')) {
      if (args[j] === '-v' || args[j] === '-V') return null;
      j += 1;
    }
    return j < args.length ? analyzeWords(args.slice(j), ctx, depth + 1) : null;
  }
  if (cmd === 'exec') {
    let j = 0;
    while (j < args.length) {
      if (args[j] === '-a') {
        j += 2;
        continue;
      }
      if (args[j] === '--') {
        j += 1;
        break;
      }
      if (args[j].startsWith('-')) j += 1;
      else break;
    }
    return j < args.length ? analyzeWords(args.slice(j), ctx, depth + 1) : null;
  }
  if (['time', 'nohup', 'winpty', 'call'].includes(cmd)) {
    let j = 0;
    while (j < args.length && args[j] === '-') j += 1;
    return j < args.length ? analyzeWords(args.slice(j), ctx, depth + 1) : null;
  }
  if (cmd === 'git') return analyzeGit(args);
  return null;
}

function checkRedirs(redirs, ctx) {
  for (const redir of redirs) {
    if (!redir.op.includes('>')) continue;
    const target = String(redir.target || '');
    if (!target || target.startsWith('&')) continue;
    if ((redir.op === '>&' || redir.op === '<&') && /^(?:\d+-?|-)$/.test(target)) continue;
    const reason = protectedWordReason(target, ctx, 'both');
    if (reason) return reason;
  }
  return null;
}

function analyzeCommand(command, ctx, depth) {
  if (depth > 8) return null;
  if (Array.isArray(command)) return analyzeWords(command.map((word) => String(word)), ctx, depth);
  const { segments, nested } = tokenizeShell(String(command));
  for (const segment of segments) {
    const redirReason = checkRedirs(segment.redirs, ctx);
    if (redirReason) return redirReason;
    const wordReason = analyzeWords(segment.words, ctx, depth);
    if (wordReason) return wordReason;
  }
  for (const inner of nested) {
    const reason = analyzeCommand(inner, ctx, depth + 1);
    if (reason) return reason;
  }
  return null;
}

function parsePatchPaths(text) {
  const out = [];
  const clean = (value) => {
    let filePath = String(value).trim();
    if ((filePath.startsWith('"') && filePath.endsWith('"')) || (filePath.startsWith("'") && filePath.endsWith("'"))) {
      filePath = filePath.slice(1, -1);
    }
    if (!filePath || /^(?:\/dev\/null|nul)$/i.test(filePath)) return null;
    return filePath;
  };
  let custom = false;
  for (const line of String(text).split(/\r?\n/)) {
    const match = line.match(/^\s*\*\*\* (?:Add|Update|Delete|Rename) File:\s*(.+?)\s*$/i);
    if (match) {
      const filePath = clean(match[1]);
      if (filePath) out.push(filePath);
      custom = true;
      continue;
    }
    const move = line.match(/^\s*\*\*\* (?:Move to|Move from):\s*(.+?)\s*$/i);
    if (move) {
      const filePath = clean(move[1]);
      if (filePath) out.push(filePath);
      custom = true;
    }
  }
  if (custom) return out;
  for (const line of String(text).split(/\r?\n/)) {
    const gitDiff = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (gitDiff) {
      for (const candidate of [gitDiff[1], gitDiff[2]]) {
        const filePath = clean(candidate);
        if (filePath) out.push(filePath);
      }
      continue;
    }
    if (line.startsWith('+++ ') || line.startsWith('--- ')) {
      let rest = line.slice(4).split('\t')[0].trim();
      if (rest.startsWith('b/') || rest.startsWith('a/')) rest = rest.slice(2);
      const filePath = clean(rest);
      if (filePath) out.push(filePath);
      continue;
    }
    const moved = line.match(/^(?:rename|copy) (?:from|to) (.+)$/);
    if (moved) {
      const filePath = clean(moved[1]);
      if (filePath) out.push(filePath);
    }
  }
  return out;
}

function collectPathFields(value, out, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return;
  if (Array.isArray(value)) {
    for (const item of value) collectPathFields(item, out, depth + 1);
    return;
  }
  if (typeof value !== 'object') return;
  for (const [key, inner] of Object.entries(value)) {
    if (PATH_KEYS.has(key)) {
      if (typeof inner === 'string' && inner.trim()) out.push({ raw: inner.trim(), base: 'both' });
      else if (Array.isArray(inner)) {
        for (const item of inner) if (typeof item === 'string' && item.trim()) out.push({ raw: item.trim(), base: 'both' });
      }
    } else if (inner && typeof inner === 'object') {
      collectPathFields(inner, out, depth + 1);
    }
  }
}

function getPatchStrings(input) {
  const toolInput = input?.tool_input;
  const tool = String(input?.tool_name || '').toLowerCase();
  const out = [];
  const add = (value) => {
    if (typeof value !== 'string' || !value.trim()) return;
    if (tool.includes('patch') || /^\s*\*\*\* (?:Add|Update|Delete|Rename) File:/m.test(value) || /^\s*diff --git /m.test(value)) {
      out.push(value);
    }
  };
  if (typeof toolInput === 'string') add(toolInput);
  else if (toolInput && typeof toolInput === 'object') {
    add(toolInput.patch);
    add(toolInput.input);
  }
  return out;
}

function isShellToolName(name) {
  const lower = String(name || '').toLowerCase();
  if (!lower) return false;
  if (/^(?:bash|sh|shell|exec|exec_command|execute_command|command|terminal|run_shell_command|run_command|powershell|pwsh|cmd|local_shell|container\.exec)$/.test(lower)) {
    return true;
  }
  return /(?:shell|bash|terminal|run_command)/.test(lower);
}

function isReadToolName(name) {
  if (/^search_replace$/i.test(name)) return false;
  const lower = String(name || '').toLowerCase();
  return /(?:^|[_.-])(?:read|view|glob|grep|list|ls|find|search|fetch|get_file)(?:[_.-]|$)/.test(lower);
}

function isEditToolName(name) {
  const lower = String(name || '').toLowerCase();
  return /edit|write|create|patch|replace|delete|remove|move|rename|notebook|insert|apply|str_replace|save/.test(lower);
}

function getCommands(input) {
  const toolInput = input?.tool_input;
  let command;
  if (toolInput && typeof toolInput === 'object' && !Array.isArray(toolInput)) command = toolInput.command ?? toolInput.cmd;
  else if (typeof toolInput === 'string' && isShellToolName(input?.tool_name)) command = toolInput;
  if (command === undefined || command === null) command = input?.command ?? input?.cmd;
  if (typeof command === 'string') return command.trim() ? [command] : [];
  if (Array.isArray(command) && command.length > 0) return [command.map((word) => String(word))];
  return [];
}

function rawEditEntries(input) {
  const toolInput = input?.tool_input;
  const entries = [];
  if (toolInput && typeof toolInput === 'object') collectPathFields(toolInput, entries);
  else if (typeof toolInput === 'string') {
    for (const filePath of parsePatchPaths(toolInput)) entries.push({ raw: filePath, base: 'root' });
  }
  if (entries.length === 0 && input && typeof input === 'object') {
    for (const key of PATH_KEYS) {
      const value = input[key];
      if (typeof value === 'string' && value.trim()) entries.push({ raw: value.trim(), base: 'both' });
    }
  }
  for (const patch of getPatchStrings(input)) {
    for (const filePath of parsePatchPaths(patch)) entries.push({ raw: filePath, base: 'root' });
  }
  return entries;
}

function resolveEntry(raw, base, ctx, mode) {
  const expanded = expandHome(String(raw));
  if (path.isAbsolute(expanded)) return [path.resolve(expanded)];
  if (base === 'root') return [path.resolve(ctx.root, expanded)];
  return pathCandidates(expanded, ctx, mode);
}

export function analyzePre(input) {
  const ctx = buildContext(input);
  const tool = input?.tool_name;
  const commands = getCommands(input);
  for (const command of commands) {
    const reason = analyzeCommand(command, ctx, 0);
    if (reason) return reason;
  }
  if (isShellToolName(tool) && commands.length === 0) return null;
  const patches = getPatchStrings(input);
  const entries = rawEditEntries(input);
  const writeLike =
    !isReadToolName(tool) &&
    (!isShellToolName(tool) || patches.length > 0) &&
    (isEditToolName(tool) || patches.length > 0 || entries.length > 0);
  if (!writeLike) return null;
  for (const entry of entries) {
    for (const abs of resolveEntry(entry.raw, entry.base, ctx, 'both')) {
      const reason = protectedTargetReason(abs, ctx);
      if (reason) return reason;
    }
  }
  return null;
}

export function getChangedPaths(input, ctx) {
  const tool = input?.tool_name;
  if (isShellToolName(tool) || isReadToolName(tool)) return [];
  const patches = getPatchStrings(input);
  if (!isEditToolName(tool) && patches.length === 0 && rawEditEntries(input).length === 0) return [];
  const out = [];
  const seen = new Set();
  for (const entry of rawEditEntries(input)) {
    for (const abs of resolveEntry(entry.raw, entry.base, ctx, entry.base === 'root' ? 'root' : 'cwd')) {
      const key = keyOf(abs);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(abs);
    }
  }
  return out;
}

async function main() {
  const argMode = String(process.argv[2] || '').toLowerCase();
  let input;
  try {
    const raw = readFileSync(0, 'utf8');
    if (!raw.trim()) return;
    input = JSON.parse(raw);
  } catch {
    return;
  }
  const event = String(input?.hook_event_name || input?.event || '').toLowerCase();
  const mode = argMode === 'post' || argMode === 'pre' ? argMode : /post|after/.test(event) ? 'post' : 'pre';
  if (mode === 'pre') {
    const reason = analyzePre(input);
    if (reason) {
      process.stderr.write(`${reason}\n`);
      process.exitCode = 2;
    }
    return;
  }
  const ctx = buildContext(input);
  const paths = getChangedPaths(input, ctx);
  if (paths.length === 0) return;
  let feedback = [];
  try {
    const mod = await import('./edit.mjs');
    if (typeof mod.checkEdits === 'function') feedback = await mod.checkEdits(ctx.root, paths);
  } catch {
    return;
  }
  const lines = (Array.isArray(feedback) ? feedback : []).map((item) => String(item)).filter(Boolean);
  if (lines.length > 0) {
    process.stderr.write(`${lines.join('\n')}\n`);
    process.exitCode = 2;
  }
}

const isMain =
  process.argv[1] && keyOf(path.resolve(process.argv[1])) === keyOf(fileURLToPath(import.meta.url));
if (isMain) {
  try {
    await main();
  } catch {
    // A malformed hook payload must never crash a tool call or leak its contents.
  }
}
