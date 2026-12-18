#!/usr/bin/env node
// G0 ratchet: count rule sites per file against a baseline that may only
// shrink. Project rules live in tools/guards/gate-rules.json; each rule names
// its entry points and a navigational fix line (FOUND-01, FOUND-02, FOUND-04).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { git } from './git-env.mjs';

export const RULES_PATH = 'tools/guards/gate-rules.json';
export const BASELINE_PATH = 'tools/guards/foundation-baseline.json';
const USAGE =
  'node tools/guards/foundation-gate.mjs --check|--staged|--write-baseline|--shrink|--hook pre-commit|commit-msg <file>|pre-merge-commit';
const PRUNED_DIRS = new Set([
  '.git',
  'node_modules',
  'target',
  'dist',
  'build',
  'coverage',
  'vendor',
  '__pycache__',
  '.venv',
]);
const MAX_SCAN_BYTES = 1024 * 1024;
const FIX_WAIVER =
  'GATE-WAIVER: user YYYY-MM-DD "<user\'s words>" in the commit message; shrinks need no waiver';

function gitOrThrow(cwd, args, what) {
  const res = git(cwd, args);
  if (res.error || res.status !== 0) {
    const detail = (res.stderr || res.error?.message || 'git failed').trim();
    throw new Error(`${what}: ${detail}`);
  }
  return res.stdout;
}

function findRepoRoot(startDir) {
  const res = git(startDir, ['rev-parse', '--show-toplevel']);
  if (res.status === 0 && res.stdout.trim()) return path.resolve(res.stdout.trim());
  return path.resolve(startDir);
}

function globToRegExp(glob) {
  const normalized = String(glob).replace(/\\/g, '/').replace(/^\.\//, '');
  let out = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          out += '(?:.*/)?';
          i += 2;
        } else {
          out += '.*';
          i += 1;
        }
      } else {
        out += '[^/]*';
      }
    } else if (ch === '?') {
      out += '[^/]';
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${out}$`);
}

export function matchesAny(globs, rel) {
  if (!Array.isArray(globs) || globs.length === 0) return false;
  return globs.some((glob) => globToRegExp(glob).test(rel));
}

function asStringArray(value, label) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`invalid rules config ${RULES_PATH}: ${label} must be an array of strings`);
  }
  return value;
}

export function loadRules(root) {
  const full = path.join(root, RULES_PATH);
  if (!existsSync(full)) {
    throw new Error(`rules config missing at ${RULES_PATH}; copy gate-rules.example.json to ${RULES_PATH}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(full, 'utf8'));
  } catch (err) {
    throw new Error(`rules config ${RULES_PATH} is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.rules) || parsed.rules.length === 0) {
    throw new Error(`invalid rules config ${RULES_PATH}: expected an object with a non-empty "rules" array`);
  }
  const seen = new Set();
  return parsed.rules.map((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      throw new Error(`invalid rules config ${RULES_PATH}: rules[${index}] must be an object`);
    }
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) throw new Error(`invalid rules config ${RULES_PATH}: rules[${index}] needs a non-empty id`);
    if (seen.has(id)) throw new Error(`invalid rules config ${RULES_PATH}: duplicate rule id ${id}`);
    seen.add(id);
    if (typeof raw.fix !== 'string' || !raw.fix.trim()) {
      throw new Error(`invalid rules config ${RULES_PATH}: rule ${id} needs a non-empty fix message naming its entry point`);
    }
    const patterns = asStringArray(raw.patterns, `${id}.patterns`);
    if (patterns.length === 0) {
      throw new Error(`invalid rules config ${RULES_PATH}: rule ${id} needs at least one pattern`);
    }
    const include = asStringArray(raw.include, `${id}.include`);
    const exclude = asStringArray(raw.exclude, `${id}.exclude`);
    const entryPoints = asStringArray(raw.entryPoints, `${id}.entryPoints`);
    let regexes;
    try {
      regexes = patterns.map((pattern) => new RegExp(pattern, 'g'));
    } catch (err) {
      throw new Error(`invalid rules config ${RULES_PATH}: rule ${id} pattern is not valid: ${err.message}`);
    }
    return {
      id,
      regexes,
      include: include.length > 0 ? include : ['**/*'],
      exclude,
      entryPoints,
      fix: raw.fix.trim(),
    };
  });
}

function isEntryPoint(rule, rel) {
  return matchesAny(rule.entryPoints, rel);
}

function ruleApplies(rule, rel) {
  if (isEntryPoint(rule, rel)) return false;
  if (!matchesAny(rule.include, rel)) return false;
  return !matchesAny(rule.exclude, rel);
}

function walkFiles(root) {
  const files = [];
  const walk = (dir, relPrefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (PRUNED_DIRS.has(entry.name)) continue;
        walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile()) {
        files.push(rel);
      }
    }
  };
  walk(root, '');
  return files.sort();
}

function normalizeLine(line) {
  return line.trim().replace(/\s+/g, ' ');
}

function countInLine(regex, line) {
  regex.lastIndex = 0;
  let count = 0;
  let match = regex.exec(line);
  while (match !== null) {
    count += 1;
    if (match.index === regex.lastIndex) regex.lastIndex += 1;
    match = regex.exec(line);
  }
  return count;
}

function createAccumulator() {
  return { files: [], counts: {}, lines: {}, sites: {}, stagedFiles: null };
}

function scanContent(applicable, rel, content, acc) {
  const lines = content.split(/\r?\n/);
  for (const rule of applicable) {
    const matchedLines = [];
    const sites = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      let matches = 0;
      for (const regex of rule.regexes) matches += countInLine(regex, line);
      if (matches === 0) continue;
      matchedLines.push(`L${i + 1}: ${line.trim()}`);
      const site = normalizeLine(line);
      for (let k = 0; k < matches; k += 1) sites.push(site);
    }
    if (sites.length === 0) continue;
    if (!acc.counts[rule.id]) acc.counts[rule.id] = {};
    acc.counts[rule.id][rel] = sites.length;
    if (!acc.lines[rule.id]) acc.lines[rule.id] = {};
    acc.lines[rule.id][rel] = matchedLines;
    if (!acc.sites[rule.id]) acc.sites[rule.id] = {};
    acc.sites[rule.id][rel] = sites.sort();
  }
}

function readScannable(pathname) {
  let buf;
  try {
    buf = readFileSync(pathname);
  } catch {
    return null;
  }
  if (buf.length > MAX_SCAN_BYTES || buf.includes(0)) return null;
  return buf.toString('utf8');
}

export function scanTree(root, rules) {
  const acc = createAccumulator();
  for (const rel of walkFiles(root)) {
    const applicable = rules.filter((rule) => ruleApplies(rule, rel));
    if (applicable.length === 0) continue;
    const content = readScannable(path.join(root, rel));
    if (content === null) continue;
    scanContent(applicable, rel, content, acc);
  }
  return acc;
}

function stagedPaths(root) {
  const out = gitOrThrow(
    root,
    ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
    'git diff --cached failed'
  );
  return out
    .split('\0')
    .map((value) => value.trim())
    .filter(Boolean)
    .sort();
}

export function scanStaged(root, rules) {
  const acc = createAccumulator();
  const staged = stagedPaths(root);
  acc.stagedFiles = new Set(staged);
  for (const rel of staged) {
    const applicable = rules.filter((rule) => ruleApplies(rule, rel));
    if (applicable.length === 0) continue;
    const content = gitOrThrow(root, ['show', `:${rel}`], `git show :${rel} failed`);
    scanContent(applicable, rel, content, acc);
  }
  return acc;
}

function parseBaselineText(text, label) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error(`${label} is not valid JSON: ${err.message}; fix: regenerate the baseline`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object; fix: regenerate the baseline`);
  }
  return parsed;
}

function loadBaseline(root, { fromIndex = false } = {}) {
  if (fromIndex) {
    const res = git(root, ['show', `:${BASELINE_PATH}`]);
    if (res.error || res.status !== 0) {
      const detail = (res.stderr || res.error?.message || 'git show failed').trim();
      throw new Error(
        `baseline missing or unreadable in git index at ${BASELINE_PATH}: ${detail}; fix: git add ${BASELINE_PATH}`
      );
    }
    return parseBaselineText(res.stdout, `index:${BASELINE_PATH}`);
  }
  const full = path.join(root, BASELINE_PATH);
  if (!existsSync(full)) return null;
  return parseBaselineText(readFileSync(full, 'utf8'), BASELINE_PATH);
}

function sitesByText(sites) {
  const counts = new Map();
  for (const site of sites) counts.set(site, (counts.get(site) || 0) + 1);
  return counts;
}

function baselineSites(value, ruleId, file) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new Error(`baseline ${ruleId} ${file} must be an array of site strings; fix: regenerate the baseline`);
  }
  return value.map((item) => String(item));
}

function evaluate(rules, current, baseline, restrictFiles) {
  const fails = [];
  const shrinks = [];
  const summaries = [];
  for (const rule of rules) {
    const baseByFile = baseline[rule.id] ?? {};
    if (typeof baseByFile !== 'object' || Array.isArray(baseByFile)) {
      throw new Error(`baseline ${rule.id} must map file paths to site arrays; fix: regenerate the baseline`);
    }
    const nowByFile = current.sites[rule.id] ?? {};
    const files = restrictFiles
      ? [...restrictFiles].sort()
      : [...new Set([...Object.keys(baseByFile), ...Object.keys(nowByFile)])].sort();
    let baseTotal = 0;
    let nowTotal = 0;
    let failCount = 0;
    let shrinkCount = 0;
    for (const file of files) {
      const baseList = baselineSites(baseByFile[file], rule.id, file);
      const nowList = nowByFile[file] ?? [];
      const baseCounts = sitesByText(baseList);
      const nowCounts = sitesByText(nowList);
      const added = [];
      for (const [text, count] of nowCounts) {
        const before = baseCounts.get(text) || 0;
        for (let i = 0; i < count - before; i += 1) added.push(text);
      }
      baseTotal += baseList.length;
      nowTotal += nowList.length;
      if (added.length > 0) {
        failCount += 1;
        fails.push({
          rule: rule.id,
          file,
          base: baseList.length,
          now: nowList.length,
          added: added.sort(),
          lines: current.lines[rule.id]?.[file] ?? [],
          fix: rule.fix,
        });
      } else if (nowList.length < baseList.length) {
        shrinkCount += 1;
        shrinks.push({ rule: rule.id, file, base: baseList.length, now: nowList.length });
      }
    }
    summaries.push(
      `GATE SUMMARY ${rule.id}: baseline ${baseTotal} now ${nowTotal} fail ${failCount} shrink ${shrinkCount}`
    );
  }
  return { fails, shrinks, summaries };
}

function formatShrink(entry) {
  return `GATE SHRINK ${entry.rule} ${entry.file}: baseline ${entry.base} → now ${entry.now}`;
}

function formatFail(entry, prefix = 'GATE FAIL') {
  const lines = [`${prefix} ${entry.rule} ${entry.file}: baseline ${entry.base} → now ${entry.now}`];
  for (const text of entry.added ?? []) lines.push(`  added site: ${text}`);
  for (const line of entry.lines ?? []) lines.push(`  ${line}`);
  if (entry.fix) lines.push(`  fix: ${entry.fix}`);
  return lines.join('\n');
}

function formatFinding(finding, prefix = 'GATE FAIL') {
  const lines = [`${prefix} ${finding.rule}${finding.file ? ` ${finding.file}` : ''}: ${finding.message}`];
  if (finding.lines) for (const line of finding.lines) lines.push(`  ${line}`);
  if (finding.fix) lines.push(`  fix: ${finding.fix}`);
  return lines.join('\n');
}

function normalizeBaselineSites(acc, rules) {
  const out = {};
  for (const rule of rules) {
    const byFile = acc.sites[rule.id];
    if (!byFile) continue;
    const files = {};
    for (const file of Object.keys(byFile).sort()) {
      const list = [...byFile[file]].sort();
      if (list.length > 0) files[file] = list;
    }
    if (Object.keys(files).length > 0) out[rule.id] = files;
  }
  return out;
}

function entriesCount(baseline) {
  return Object.values(baseline).reduce((sum, files) => sum + Object.keys(files || {}).length, 0);
}

function writeJson(root, rel, value) {
  const full = path.join(root, rel);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function shrinkBaseline(existing, current, rules) {
  const shrunk = {};
  let changed = 0;
  for (const rule of rules) {
    const baseByFile = existing[rule.id] ?? {};
    const kept = {};
    for (const file of Object.keys(baseByFile).sort()) {
      const baseList = baselineSites(baseByFile[file], rule.id, file);
      const nowList = current.sites[rule.id]?.[file] ?? [];
      const baseCounts = sitesByText(baseList);
      const nowCounts = sitesByText(nowList);
      const keptList = [];
      for (const text of [...baseCounts.keys()].sort()) {
        const keep = Math.min(baseCounts.get(text), nowCounts.get(text) || 0);
        for (let i = 0; i < keep; i += 1) keptList.push(text);
      }
      keptList.sort();
      if (keptList.length < baseList.length) {
        changed += 1;
        console.log(
          formatShrink({ rule: rule.id, file, base: baseList.length, now: keptList.length })
        );
      }
      if (keptList.length > 0) kept[file] = keptList;
    }
    if (Object.keys(kept).length > 0) shrunk[rule.id] = kept;
  }
  return { shrunk, changed };
}

function runWriteBaseline(root, flags) {
  const full = path.join(root, BASELINE_PATH);
  const exists = existsSync(full);
  if (exists && !flags.shrink) {
    console.error(
      `GATE REFUSE: baseline already exists at ${BASELINE_PATH}; use --shrink to lower it`
    );
    return 1;
  }
  if (!exists) {
    if (flags.shrink && !flags.writeBaseline) {
      console.error('GATE REFUSE: baseline does not exist; run --write-baseline');
      return 1;
    }
    const rules = loadRules(root);
    const baseline = normalizeBaselineSites(scanTree(root, rules), rules);
    writeJson(root, BASELINE_PATH, baseline);
    console.log(`Baseline written: ${BASELINE_PATH} (${entriesCount(baseline)} file entries)`);
    return 0;
  }
  const rules = loadRules(root);
  const existing = loadBaseline(root);
  const result = shrinkBaseline(existing, scanTree(root, rules), rules);
  writeJson(root, BASELINE_PATH, result.shrunk);
  console.log(`Baseline shrunk: ${result.changed} lowered`);
  return 0;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function entryListIncrease(oldList, newList) {
  const tally = (list) => {
    const map = new Map();
    for (const item of list) {
      const key = stableStringify(item);
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  };
  const before = tally(Array.isArray(oldList) ? oldList : []);
  for (const [key, count] of tally(newList)) {
    if (count > (before.get(key) || 0)) return true;
  }
  return false;
}

function structuredIncrease(oldVal, newVal) {
  if (Array.isArray(newVal)) return entryListIncrease(oldVal, newVal);
  if (newVal && typeof newVal === 'object') {
    if (!oldVal || typeof oldVal !== 'object' || Array.isArray(oldVal)) {
      return Object.keys(newVal).some((key) => structuredIncrease(undefined, newVal[key]));
    }
    for (const key of Object.keys(newVal)) {
      if (!Object.prototype.hasOwnProperty.call(oldVal, key)) {
        if (structuredIncrease(undefined, newVal[key])) return true;
      } else if (structuredIncrease(oldVal[key], newVal[key])) {
        return true;
      }
    }
    return false;
  }
  if (typeof newVal === 'number') return typeof oldVal === 'number' ? newVal > oldVal : newVal > 0;
  if (typeof newVal === 'string') {
    return typeof oldVal === 'string' ? newVal !== oldVal && newVal.length > 0 : newVal.length > 0;
  }
  if (typeof newVal === 'boolean') return typeof oldVal === 'boolean' ? newVal && !oldVal : newVal;
  return false;
}

export function hasBaselineIncrease(oldJson, newJson) {
  return structuredIncrease(oldJson, newJson);
}

function stagedBaselineFinding(root) {
  const changed = gitOrThrow(
    root,
    ['diff', '--cached', '--name-only', '-z', '--', BASELINE_PATH],
    'git diff --cached failed'
  )
    .split('\0')
    .map((value) => value.trim())
    .filter(Boolean);
  if (changed.length === 0) return null;
  const headRes = git(root, ['show', `HEAD:${BASELINE_PATH}`]);
  const oldText = headRes.status === 0 && headRes.stdout ? headRes.stdout : null;
  const indexRes = git(root, ['show', `:${BASELINE_PATH}`]);
  const newText = indexRes.status === 0 && indexRes.stdout ? indexRes.stdout : null;
  if (newText === null) {
    return {
      rule: 'WAIVER',
      file: BASELINE_PATH,
      message: 'guarded baseline deleted or replaced vs HEAD',
      fix: FIX_WAIVER,
    };
  }
  const oldJson = oldText === null ? {} : parseBaselineText(oldText, `HEAD:${BASELINE_PATH}`);
  const newJson = parseBaselineText(newText, `index:${BASELINE_PATH}`);
  if (!hasBaselineIncrease(oldJson, newJson)) return null;
  return {
    rule: 'WAIVER',
    file: BASELINE_PATH,
    message: 'guarded baseline increase or replacement without GATE-WAIVER',
    fix: FIX_WAIVER,
  };
}

export function parseWaiver(message) {
  const match = /^GATE-WAIVER:\s*user\s+(\d{4}-\d{2}-\d{2})\s+"([^"\r\n]+)"\s*$/m.exec(message);
  if (!match) return null;
  const date = match[1];
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  const words = match[2].trim();
  if (!words) return null;
  return { date, words };
}

function stagedEvaluation(root) {
  const rules = loadRules(root);
  const baseline = loadBaseline(root, { fromIndex: true });
  const current = scanStaged(root, rules);
  return { rules, ...evaluate(rules, current, baseline, current.stagedFiles) };
}

function runCheck(root, { staged }) {
  const rules = loadRules(root);
  const baseline = staged ? loadBaseline(root, { fromIndex: true }) : loadBaseline(root);
  if (!baseline) {
    throw new Error(`baseline missing at ${BASELINE_PATH}; run node tools/guards/foundation-gate.mjs --write-baseline`);
  }
  const current = staged ? scanStaged(root, rules) : scanTree(root, rules);
  const result = evaluate(rules, current, baseline, staged ? current.stagedFiles : null);
  for (const shrink of result.shrinks) console.log(formatShrink(shrink));
  for (const fail of result.fails) console.log(formatFail(fail));
  for (const summary of result.summaries) console.log(summary);
  if (result.fails.length > 0) return 1;
  console.log('GATE OK');
  return 0;
}

function runHookPreCommit(root) {
  const result = stagedEvaluation(root);
  for (const shrink of result.shrinks) console.log(formatShrink(shrink));
  for (const fail of result.fails) console.log(formatFail(fail, 'GATE WARN'));
  for (const summary of result.summaries) console.log(summary);
  if (result.fails.length > 0) {
    console.log('GATE NOTE: pre-commit reports warnings; commit-msg enforces failure or GATE-WAIVER');
  } else {
    console.log('GATE OK');
  }
  return 0;
}

function runHookCommitMsg(root, msgFile) {
  if (!msgFile) throw new Error(`commit-msg hook requires the message file path; run ${USAGE}`);
  const message = readFileSync(msgFile, 'utf8');
  const waiver = parseWaiver(message);
  const result = stagedEvaluation(root);
  const findings = result.fails.map((fail) => ({
    rule: fail.rule,
    file: fail.file,
    message: `baseline ${fail.base} → now ${fail.now}`,
    lines: fail.lines,
    fix: fail.fix,
  }));
  const baselineFinding = stagedBaselineFinding(root);
  if (baselineFinding) findings.push(baselineFinding);
  for (const shrink of result.shrinks) console.log(formatShrink(shrink));
  for (const summary of result.summaries) console.log(summary);
  if (findings.length === 0) {
    console.log('GATE OK');
    return 0;
  }
  if (waiver) {
    console.log(
      `GATE WAIVER accepted (${findings.length} finding(s)): user ${waiver.date} "${waiver.words}"`
    );
    console.log('GATE OK');
    return 0;
  }
  for (const finding of findings) console.log(formatFinding(finding, 'GATE FAIL'));
  return 1;
}

function parseArgs(argv) {
  const flags = { check: false, staged: false, writeBaseline: false, shrink: false, hook: null, hookArg: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') flags.check = true;
    else if (arg === '--staged') flags.staged = true;
    else if (arg === '--write-baseline') flags.writeBaseline = true;
    else if (arg === '--shrink') flags.shrink = true;
    else if (arg === '--hook') {
      const value = argv[i + 1];
      if (!value) {
        console.error(`GATE FAIL: missing value for --hook\nfix: run ${USAGE}`);
        process.exit(2);
      }
      flags.hook = value;
      i += 1;
      if (value === 'commit-msg') {
        flags.hookArg = argv[i + 1] || '';
        if (argv[i + 1]) i += 1;
      }
    } else {
      console.error(`GATE FAIL: unknown argument ${arg}\nfix: run ${USAGE}`);
      process.exit(2);
    }
  }
  return flags;
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  const root = findRepoRoot(process.cwd());
  if (flags.hook) {
    if (flags.hook === 'pre-commit') process.exitCode = runHookPreCommit(root);
    else if (flags.hook === 'commit-msg') process.exitCode = runHookCommitMsg(root, flags.hookArg);
    else if (flags.hook === 'pre-merge-commit') process.exitCode = runCheck(root, { staged: false });
    else {
      console.error(`GATE FAIL: unknown hook ${flags.hook}\nfix: run ${USAGE}`);
      process.exitCode = 2;
    }
    return;
  }
  if (flags.writeBaseline || flags.shrink) {
    process.exitCode = runWriteBaseline(root, flags);
    return;
  }
  process.exitCode = runCheck(root, { staged: flags.staged && !flags.check });
}

const isDirect =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isDirect) {
  try {
    main();
  } catch (err) {
    console.error(`GATE FAIL: ${err.message}`);
    process.exitCode = 1;
  }
}

export { evaluate, findRepoRoot };
