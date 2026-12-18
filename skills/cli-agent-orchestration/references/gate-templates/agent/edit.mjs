// Post-edit reuse hint (FOUND-04, G12): new definitions in edited files that
// match a shared export in tools/guards/reuse-catalog.json are reported with
// the existing symbol's location. Reads only; never edits or logs file content.
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { git } from '../git-env.mjs';

const MAX_FILES = 32;
const MAX_FILE_BYTES = 1024 * 1024;
const SOURCE_EXT_RE = /\.(?:[cm]?[jt]sx?|py|rs)$/i;
const JS_PATTERNS = [
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/,
  /^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
];
const PY_PATTERNS = [
  /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/,
  /^\s*class\s+([A-Za-z_]\w*)/,
];
const RUST_PATTERNS = [
  /^\s*(?:pub(?:\s*\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+([A-Za-z_]\w*)/,
  /^\s*(?:pub(?:\s*\([^)]*\))?\s+)?(?:struct|enum|trait)\s+([A-Za-z_]\w*)/,
];

function loadCatalog(root) {
  let parsed;
  try {
    const raw = readFileSync(path.join(root, 'tools', 'guards', 'reuse-catalog.json'), 'utf8');
    parsed = JSON.parse(raw);
  } catch {
    return new Map();
  }
  const entries = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.entries) ? parsed.entries : [];
  const byName = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry.name !== 'string' || typeof entry.path !== 'string') continue;
    if (!byName.has(entry.name)) {
      byName.set(entry.name, {
        name: entry.name,
        path: entry.path,
        line: Number.isFinite(entry.line) ? entry.line : 1,
      });
    }
  }
  return byName;
}

function isInsideRoot(rootAbs, abs) {
  const rel = path.relative(rootAbs, abs);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function readTextFile(abs) {
  let stat;
  try {
    stat = lstatSync(abs);
  } catch {
    return null;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE_BYTES) return null;
  let buf;
  try {
    buf = readFileSync(abs);
  } catch {
    return null;
  }
  if (buf.includes(0)) return null;
  return buf.toString('utf8');
}

function addedLineNumbers(root, rel) {
  const listed = git(root, ['ls-files', '--error-unmatch', '--', rel]);
  if (listed.error || listed.status !== 0) return null;
  const diff = git(root, ['diff', '--no-renames', '--unified=0', '--no-color', '--', rel]);
  if (diff.error || diff.status !== 0) return null;
  const added = new Set();
  let newLine = 0;
  for (const raw of String(diff.stdout || '').split(/\r?\n/)) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }
    if (raw.startsWith('+++') || raw.startsWith('---')) continue;
    if (raw.startsWith('+')) {
      added.add(newLine);
      newLine += 1;
    } else if (raw.startsWith(' ')) {
      newLine += 1;
    }
  }
  return added;
}

function definitionPatterns(rel) {
  if (rel.endsWith('.py')) return PY_PATTERNS;
  if (rel.endsWith('.rs')) return RUST_PATTERNS;
  return JS_PATTERNS;
}

function hasReuseIgnore(lines, index) {
  for (let i = index; i >= Math.max(0, index - 3); i -= 1) {
    if (/reuse-ignore:/i.test(lines[i])) return true;
  }
  return false;
}

function findDefinitions(rel, content, candidates) {
  const patterns = definitionPatterns(rel);
  const lines = content.split(/\r?\n/);
  const found = [];
  for (const lineNo of [...candidates].sort((a, b) => a - b)) {
    const raw = lines[lineNo - 1];
    if (raw === undefined) continue;
    const trimmed = raw.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
    for (const pattern of patterns) {
      const match = pattern.exec(raw);
      if (!match) continue;
      if (!hasReuseIgnore(lines, lineNo - 1)) found.push({ line: lineNo, name: match[1] });
      break;
    }
  }
  return found;
}

function checkEditsSync(root, paths) {
  if (typeof root !== 'string' || !root.trim()) return [];
  const rootAbs = path.resolve(root);
  const input = typeof paths === 'string' ? [paths] : paths && typeof paths[Symbol.iterator] === 'function' ? [...paths] : [];
  const catalog = loadCatalog(rootAbs);
  if (catalog.size === 0) return [];
  const findings = [];
  const seen = new Set();
  let checked = 0;
  for (const raw of input) {
    if (checked >= MAX_FILES) break;
    if (typeof raw !== 'string' || !raw) continue;
    const abs = path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(rootAbs, raw);
    if (!isInsideRoot(rootAbs, abs)) continue;
    const rel = path.relative(rootAbs, abs).split(path.sep).join('/');
    if (!SOURCE_EXT_RE.test(rel)) continue;
    const key = process.platform === 'win32' ? rel.toLowerCase() : rel;
    if (seen.has(key)) continue;
    seen.add(key);
    const content = readTextFile(abs);
    if (content === null) continue;
    checked += 1;
    const added = addedLineNumbers(rootAbs, rel);
    const candidates = added ?? content.split(/\r?\n/).map((_, index) => index + 1);
    for (const definition of findDefinitions(rel, content, candidates)) {
      const entry = catalog.get(definition.name);
      if (!entry || entry.path === rel) continue;
      const location = entry.line ? `${entry.path}:${entry.line}` : entry.path;
      findings.push(
        `REUSE ${rel}:${definition.line} new ${definition.name} matches ${location} - reuse it or add // reuse-ignore: <reason>`
      );
    }
  }
  return [...new Set(findings)].sort();
}

export async function checkEdits(root, paths) {
  try {
    return checkEditsSync(root, paths);
  } catch {
    return [];
  }
}
