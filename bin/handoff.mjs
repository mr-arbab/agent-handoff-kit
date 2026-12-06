#!/usr/bin/env node
// Agent Handoff Kit CLI. Git collection lives here; the pure core lives in docs/core.mjs.
// Read-only Git (fixed args, no shell). Never commits, never modifies the repository.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync, realpathSync } from 'node:fs';
import { resolve, relative, dirname, basename, join, sep, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { buildHandoff, validateHandoff, renderMarkdown, renderResume, filterPaths, DEFAULT_MAX, HARD_MAX, VERSION } from '../docs/core.mjs';

export const EXIT = { OK: 0, USAGE: 1, INVALID: 2, INCOMPLETE: 3, STALE: 4, OVERFLOW: 5, EXISTS: 6 };
const MAX_FILE = 256 * 1024;
const HELP = `agent-handoff ${VERSION} — Start in Claude. Continue in Codex.

Usage:
  handoff capture --input <session.json> [--out ./handoff] [--max-chars 4000] [--overwrite] [--no-git]
  handoff validate <handoff.json> [--no-git]
  handoff resume <handoff.json> --target <claude|codex> [--no-git]

Exit codes: 0 ok/valid, 1 usage or I/O error, 2 invalid, 3 incomplete, 4 stale,
            5 over character budget (nothing written), 6 output exists (use --overwrite).
Reads Git metadata (branch, HEAD, changed paths) from the current directory. No file contents,
diffs or absolute paths are collected. Nothing is uploaded or committed.`;

class Fail extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const git = (args, cwd) => execFileSync('git', ['--no-optional-locks', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024, env: { PATH: process.env.PATH, LC_ALL: 'C', GIT_OPTIONAL_LOCKS: '0' } });

export function parsePorcelain(out) {
  const r = { staged: [], modified: [], untracked: [] };
  const parts = out.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i]; if (e.length < 4) continue;
    const x = e[0], y = e[1], p = e.slice(3);
    if (x === 'R' || x === 'C') i++; // skip original path of rename/copy
    if (x === '?' && y === '?') r.untracked.push(p);
    else { if (x !== ' ' && x !== '?') r.staged.push(p); if (y !== ' ' && y !== '?') r.modified.push(p); }
  }
  return r;
}

const realish = (p) => { const a = resolve(p); try { return realpathSync(a); } catch { return join(realpathSync(dirname(a)), basename(a)); } };

// Returns null when cwd is not inside a Git work tree. `exclude`: directories (absolute) to ignore, e.g. the handoff output.
export function collectGit(cwd = process.cwd(), exclude = []) {
  let top;
  try { top = realpathSync(git(['rev-parse', '--show-toplevel'], cwd).trim()); } catch { return null; }
  let branch = ''; let head = null;
  try { branch = git(['symbolic-ref', '--short', '-q', 'HEAD'], cwd).trim(); } catch { branch = '(detached)'; }
  try { head = git(['rev-parse', '--verify', '-q', 'HEAD'], cwd).trim() || null; } catch { head = null; }
  const prefixes = exclude.map((d) => relative(top, realish(d)).split(sep).join('/')).filter((r) => r && !r.startsWith('..') && !isAbsolute(r));
  const skip = (p) => prefixes.some((x) => p === x || p.startsWith(x + '/'));
  const st = parsePorcelain(git(['status', '--porcelain=v1', '-z', '--untracked-files=all'], cwd));
  let sensitive = 0; const out = { branch, head };
  for (const k of ['staged', 'modified', 'untracked']) {
    const f = filterPaths(st[k].filter((p) => !skip(p)));
    out[k] = f.paths.sort(); sensitive += f.sensitive;
  }
  out.excludedSensitive = sensitive;
  return out;
}

function readJson(path, label) {
  let st; try { st = statSync(path); } catch { throw new Fail(EXIT.USAGE, `cannot read ${label}: ${path}`); }
  if (!st.isFile()) throw new Fail(EXIT.USAGE, `${label} is not a file: ${path}`);
  if (st.size > MAX_FILE) throw new Fail(EXIT.INVALID, `${label} exceeds ${MAX_FILE} bytes`);
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { throw new Fail(EXIT.INVALID, `${label} is not valid JSON`); }
}

function parseArgs(argv) {
  const o = { _: [], flags: new Set() }; const withVal = new Set(['input', 'out', 'target', 'max-chars']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') o.flags.add('help');
    else if (a.startsWith('--')) {
      const k = a.slice(2);
      if (withVal.has(k)) { if (i + 1 >= argv.length) throw new Fail(EXIT.USAGE, `--${k} needs a value`); o[k] = argv[++i]; }
      else if (['help', 'overwrite', 'no-git'].includes(k)) o.flags.add(k);
      else throw new Fail(EXIT.USAGE, `unknown option: ${a}`);
    } else o._.push(a);
  }
  return o;
}

async function confirm(q) {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const ans = await new Promise((r) => rl.question(q, r)); rl.close();
  return /^y(es)?$/i.test(ans.trim());
}

const reasons = (v) => [...v.stale, ...v.incomplete, ...v.errors];
const CODE = { valid: EXIT.OK, incomplete: EXIT.INCOMPLETE, stale: EXIT.STALE, invalid: EXIT.INVALID };

async function main(argv, io) {
  const o = parseArgs(argv); const cmd = o._.shift();
  if (!cmd || o.flags.has('help') || cmd === 'help') { io.out(HELP); return cmd || o.flags.has('help') ? EXIT.OK : EXIT.USAGE; }
  const useGit = !o.flags.has('no-git');
  if (cmd === 'capture') {
    if (!o.input) throw new Fail(EXIT.USAGE, 'capture needs --input <session.json>');
    const max = o['max-chars'] === undefined ? DEFAULT_MAX : Number(o['max-chars']);
    if (!Number.isInteger(max) || max < 500 || max > HARD_MAX) throw new Fail(EXIT.USAGE, `--max-chars must be an integer from 500 to ${HARD_MAX}`);
    const outDir = resolve(o.out || './handoff');
    const raw = readJson(resolve(o.input), 'input');
    const g = useGit ? collectGit(process.cwd(), [outDir]) : null;
    if (useGit && !g) io.err('warning: not a Git repository; handoff will have no Git metadata');
    const h = buildHandoff(raw, g);
    const v = validateHandoff(h, null);
    if (v.state === 'invalid') throw new Fail(EXIT.INVALID, 'invalid input:\n  - ' + v.errors.join('\n  - '));
    const md = renderMarkdown(h, { maxChars: max });
    if (md.overflow) throw new Fail(EXIT.OVERFLOW, `Markdown is ${md.chars} characters, over the ${max} budget. Nothing written. Shorten the input (fewer or shorter items); content is never truncated silently.`);
    const files = [join(outDir, 'handoff.json'), join(outDir, 'HANDOFF.md')];
    const existing = files.filter(existsSync);
    if (existing.length && !o.flags.has('overwrite')) {
      if (!(await confirm(`${existing.map((f) => basename(f)).join(', ')} exist in ${outDir}. Overwrite? [y/N] `)))
        throw new Fail(EXIT.EXISTS, 'output exists; re-run with --overwrite to replace it');
    }
    mkdirSync(outDir, { recursive: true });
    writeFileSync(files[0], JSON.stringify(h, null, 2) + '\n');
    writeFileSync(files[1], md.text);
    io.out(`wrote handoff.json and HANDOFF.md (${md.chars}/${max} chars)\nstate: ${v.state}`);
    for (const r of [...v.incomplete, ...v.warnings]) io.err(`  - ${r}`);
    return EXIT.OK;
  }
  if (cmd === 'validate' || cmd === 'resume') {
    const file = o._[0]; if (!file) throw new Fail(EXIT.USAGE, `${cmd} needs a handoff.json path`);
    if (cmd === 'resume' && !['claude', 'codex'].includes(o.target)) throw new Fail(EXIT.USAGE, 'resume needs --target claude|codex');
    const path = resolve(file); const h = readJson(path, 'handoff');
    const g = useGit && h && h.git ? collectGit(process.cwd(), [dirname(path)]) : null;
    const v = validateHandoff(h, g);
    if (v.state === 'invalid') throw new Fail(EXIT.INVALID, 'invalid handoff:\n  - ' + v.errors.join('\n  - '));
    for (const w of v.warnings) io.err(`warning: ${w}`);
    if (cmd === 'validate') {
      io.out(`state: ${v.state}`); for (const r of reasons(v)) io.out(`  - ${r}`);
      if (g === null && h.git && useGit) io.err('warning: not in a Git repository; staleness not checked');
      io.out('note: staleness compares branch, HEAD and changed-path lists only; it is not full verification.');
      return CODE[v.state];
    }
    io.out(renderResume(h, o.target, v).trimEnd());
    return EXIT.OK;
  }
  throw new Fail(EXIT.USAGE, `unknown command: ${cmd}\n\n${HELP}`);
}

export async function run(argv, io = { out: (s) => console.log(s), err: (s) => console.error(s) }) {
  try { return await main(argv, io); } catch (e) {
    if (e instanceof Fail) { io.err(`error: ${e.message}`); return e.code; }
    io.err(`error: ${e.message}`); return EXIT.USAGE;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = await run(process.argv.slice(2));
