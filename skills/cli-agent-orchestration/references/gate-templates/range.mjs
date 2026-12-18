#!/usr/bin/env node
// Range gate (G13 and baseline growth): compare changes against a trusted
// left side. --staged compares the index with HEAD for hooks; --base compares
// the working tree with a trusted commit for CI. The trusted-base mode never
// accepts waivers from branch commit messages.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { git } from './git-env.mjs';
import { hasBaselineIncrease, parseWaiver } from './foundation-gate.mjs';

const USAGE = 'node tools/guards/range.mjs --base <sha> | --staged [--commit-msg <file>]';
const FIX_G13 =
  'tests: keep assertions and skips in the test file; restore the removed assertion or remove the skip; a waiver needs GATE-WAIVER: user YYYY-MM-DD "<user\'s words>" in the commit message; trusted-base checks never accept self-authorized waivers';
const FIX_WAIVER =
  'guarded baseline/allowlist growth needs user approval; restore it or shrink it; this gate never accepts waivers from branch commits';

const TEST_EXT_RE = /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|kts|rb|php|cs|swift|scala)$/i;
const SKIP_RE = /(?:\.skip\s*\(|\.todo\s*\(|\bx(?:it|test|describe)\s*\(|@(?:unittest\.)?skip\b|\bmark\.skip\b|#\[ignore\b)/g;
const ONLY_RE = /\.only\s*\(/g;
const ASSERT_RE = /\b(?:expect|assert)(?:\.\w+|\w+)?!?\s*\(/g;

function gitOrThrow(root, args, what) {
  const res = git(root, args);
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

function parseArgs(argv) {
  const flags = { base: null, staged: false, commitMsg: null };
  const takeValue = (arg, i) => {
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) {
      console.error(`GATE FAIL: missing value for ${arg}\nfix: run ${USAGE}`);
      process.exit(2);
    }
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base') {
      flags.base = takeValue(arg, i);
      i += 1;
    } else if (arg.startsWith('--base=')) {
      flags.base = arg.slice('--base='.length);
      if (!flags.base || flags.base.startsWith('--')) {
        console.error(`GATE FAIL: missing value for --base\nfix: run ${USAGE}`);
        process.exit(2);
      }
    } else if (arg === '--staged') {
      flags.staged = true;
    } else if (arg === '--commit-msg') {
      flags.commitMsg = takeValue(arg, i);
      i += 1;
    } else {
      console.error(`GATE FAIL: unknown argument ${arg}\nfix: run ${USAGE}`);
      process.exit(2);
    }
  }
  if (flags.staged === Boolean(flags.base)) {
    console.error(`GATE FAIL: choose exactly one of --base <sha> or --staged\nfix: run ${USAGE}`);
    process.exit(2);
  }
  if (flags.commitMsg && !flags.staged) {
    console.error(`GATE FAIL: --commit-msg is only valid with --staged\nfix: run ${USAGE}`);
    process.exit(2);
  }
  return flags;
}

function validateBase(root, base) {
  if (!base || base.startsWith('-') || /\s/.test(base)) {
    throw new Error(`invalid --base ref ${JSON.stringify(base)}; pass a commit SHA/ref`);
  }
  const out = git(root, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
  if (out.error || out.status !== 0 || !out.stdout.trim()) {
    throw new Error(`invalid --base ref ${JSON.stringify(base)}; pass an existing commit SHA/ref`);
  }
  return out.stdout.trim();
}

function parseNameStatus(text) {
  const parts = text.split('\0');
  const entries = [];
  let i = 0;
  while (i < parts.length) {
    const rawStatus = parts[i];
    if (!rawStatus) {
      i += 1;
      continue;
    }
    const status = rawStatus[0];
    if (status === 'R' || status === 'C') {
      const oldPath = parts[i + 1];
      const newPath = parts[i + 2];
      i += 3;
      if (newPath) entries.push({ status, oldPath, path: newPath });
    } else {
      const filePath = parts[i + 1];
      i += 2;
      if (filePath) entries.push({ status, path: filePath });
    }
  }
  return entries;
}

function compareEntries(root, leftName, getLeft, getRight) {
  const args =
    leftName === null
      ? ['diff', '--cached', '--name-status', '-z', '-M']
      : ['diff', '--name-status', '-z', '-M', leftName];
  const out = gitOrThrow(root, args, 'git diff --name-status failed');
  return parseNameStatus(out).map((entry) => ({
    ...entry,
    oldPath: entry.oldPath || entry.path,
    oldContent: entry.status === 'A' ? '' : getLeft(entry.oldPath || entry.path),
    newContent: entry.status === 'D' ? '' : getRight(entry.path),
  }));
}

function isGuardedBaselinePath(rel) {
  const base = rel.slice(rel.lastIndexOf('/') + 1);
  return /\.json$/i.test(base) && /(?:baseline|allowlist|inventory|waiver)/i.test(base);
}

function isTestPath(rel) {
  if (!TEST_EXT_RE.test(rel)) return false;
  if (/(?:^|\/)(?:tests?|__tests__)\//i.test(rel)) return true;
  if (/\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(rel)) return true;
  if (/(?:^|\/)test_[^/]+\.(?:py|rs|go|js|ts)$/i.test(rel)) return true;
  return /_test\.(?:py|rs|go)$/i.test(rel);
}

function countMatches(content, regex) {
  regex.lastIndex = 0;
  let count = 0;
  let match = regex.exec(content);
  while (match !== null) {
    count += 1;
    if (match.index === regex.lastIndex) regex.lastIndex += 1;
    match = regex.exec(content);
  }
  return count;
}

export function testMetrics(content) {
  return {
    only: countMatches(content, ONLY_RE),
    skips: countMatches(content, SKIP_RE),
    assertions: countMatches(content, ASSERT_RE),
  };
}

export function testWeakeningFindings(entries) {
  const findings = [];
  for (const entry of entries) {
    const rel = entry.path;
    const oldRel = entry.oldPath || entry.path;
    if (!isTestPath(rel) && !isTestPath(oldRel)) continue;
    const oldIsTest = isTestPath(oldRel);
    const newIsTest = entry.status !== 'D' && isTestPath(rel);
    if (oldIsTest && !newIsTest) {
      findings.push({
        rule: 'G13',
        file: oldRel,
        message: 'test file deleted or renamed to a non-test file; test deletion needs user approval',
        fix: FIX_G13,
        waivable: true,
      });
      continue;
    }
    if (!newIsTest) continue;
    const oldMetrics = testMetrics(entry.oldContent || '');
    const newMetrics = testMetrics(entry.newContent || '');
    if (newMetrics.only > 0) {
      findings.push({
        rule: 'G13',
        file: rel,
        message: '.only( always fails; remove it',
        fix: FIX_G13,
        always: true,
      });
    }
    if (newMetrics.skips > oldMetrics.skips) {
      findings.push({
        rule: 'G13',
        file: rel,
        message: `skip/todo/ignore count increased ${oldMetrics.skips} → ${newMetrics.skips}`,
        fix: FIX_G13,
        waivable: true,
      });
    }
    if (newMetrics.assertions < oldMetrics.assertions) {
      findings.push({
        rule: 'G13',
        file: rel,
        message: `assertion count dropped ${oldMetrics.assertions} → ${newMetrics.assertions}`,
        fix: FIX_G13,
        waivable: true,
      });
    }
  }
  return findings;
}

function baseContent(root, base, rel) {
  const res = git(root, ['show', `${base}:${rel}`]);
  return res.error || res.status !== 0 ? '' : res.stdout;
}

function headContent(root, rel) {
  const res = git(root, ['show', `HEAD:${rel}`]);
  return res.error || res.status !== 0 ? '' : res.stdout;
}

function indexContent(root, rel) {
  const res = git(root, ['show', `:${rel}`]);
  return res.error || res.status !== 0 ? '' : res.stdout;
}

function currentContent(root, rel) {
  const full = path.join(root, rel);
  if (!existsSync(full)) return null;
  try {
    return readFileSync(full, 'utf8');
  } catch {
    return null;
  }
}

function checkGuardedBaselines(root, base, entries, findings) {
  for (const entry of entries) {
    const rel = entry.path;
    const oldRel = entry.oldPath || rel;
    const candidates = [];
    if (isGuardedBaselinePath(rel)) candidates.push(rel);
    if (oldRel !== rel && isGuardedBaselinePath(oldRel)) candidates.push(oldRel);
    for (const candidate of new Set(candidates)) {
      if (entry.status === 'D' || (entry.status === 'R' && candidate === oldRel)) {
        findings.push({
          rule: 'WAIVER',
          file: candidate,
          message:
            entry.status === 'D'
              ? 'guarded baseline/allowlist deleted vs trusted base'
              : 'guarded baseline/allowlist renamed or replaced vs trusted base',
          fix: FIX_WAIVER,
        });
        continue;
      }
      const oldText =
        entry.status === 'A' || candidate !== oldRel ? null : baseContent(root, base, oldRel);
      const newText = candidate === rel ? currentContent(root, rel) : currentContent(root, candidate);
      if (newText === null) {
        findings.push({
          rule: 'WAIVER',
          file: candidate,
          message: 'guarded baseline/allowlist unreadable vs trusted base',
          fix: FIX_WAIVER,
        });
        continue;
      }
      let increased = false;
      try {
        const oldJson = oldText ? JSON.parse(oldText) : {};
        const newJson = JSON.parse(newText);
        increased = hasBaselineIncrease(oldJson, newJson);
      } catch (err) {
        findings.push({
          rule: 'WAIVER',
          file: candidate,
          message: `guarded baseline/allowlist is not valid JSON: ${err.message}`,
          fix: FIX_WAIVER,
        });
        continue;
      }
      if (increased) {
        findings.push({
          rule: 'WAIVER',
          file: candidate,
          message: 'guarded baseline/allowlist growth or replacement vs trusted base',
          fix: FIX_WAIVER,
        });
      }
    }
  }
}

function formatFinding(finding) {
  const lines = [`GATE FAIL ${finding.rule}${finding.file ? ` ${finding.file}` : ''}: ${finding.message}`];
  if (finding.fix) lines.push(`  fix: ${finding.fix}`);
  return lines.join('\n');
}

function report(findings, waiver, suffix) {
  const remaining = [];
  let waived = 0;
  for (const finding of findings) {
    if (finding.waivable && !finding.always && waiver) waived += 1;
    else remaining.push(finding);
  }
  if (waived > 0) {
    console.log(
      `GATE WAIVER accepted (${waived} finding(s)): user ${waiver.date} "${waiver.words}"`
    );
  }
  for (const finding of remaining) console.log(formatFinding(finding));
  if (remaining.length > 0) {
    if (suffix) console.log(suffix);
    return 1;
  }
  console.log('GATE OK');
  return 0;
}

function runBase(root, rawBase) {
  const base = validateBase(root, rawBase);
  const entries = compareEntries(
    root,
    base,
    (rel) => baseContent(root, base, rel),
    (rel) => currentContent(root, rel) ?? ''
  );
  const findings = [];
  checkGuardedBaselines(root, base, entries, findings);
  for (const finding of testWeakeningFindings(entries)) {
    findings.push({ ...finding, waivable: false });
  }
  return report(findings, null, `range: ${findings.length} finding(s) vs ${base}`);
}

function runStaged(root, commitMsgFile) {
  let waiver = null;
  if (commitMsgFile) {
    let message = '';
    try {
      message = readFileSync(commitMsgFile, 'utf8');
    } catch {
      message = '';
    }
    waiver = parseWaiver(message);
  }
  const entries = compareEntries(
    root,
    null,
    (rel) => headContent(root, rel),
    (rel) => indexContent(root, rel)
  );
  return report(testWeakeningFindings(entries), waiver, null);
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  const root = findRepoRoot(process.cwd());
  if (flags.staged) process.exitCode = runStaged(root, flags.commitMsg);
  else process.exitCode = runBase(root, flags.base);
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
