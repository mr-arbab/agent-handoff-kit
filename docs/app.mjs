import { buildHandoff, validateHandoff, renderMarkdown, renderResume } from './core.mjs';

const $ = (id) => document.getElementById(id);
const FIELDS = ['objective', 'completed', 'decisions', 'tests', 'blockers', 'nextAction', 'files', 'branch', 'head', 'staged', 'modified', 'untracked'];
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const cell = (s) => s.split('|').map((x) => x.trim());

const DEMO = {
  objective: 'Add rate limiting to the /api/export endpoint (synthetic demo)',
  completed: 'Token-bucket limiter module written | src/limiter.js committed; limiter unit tests pass\nWired limiter into export route',
  decisions: 'In-memory buckets for now; Redis deferred until multi-instance deploy',
  tests: 'npm test -- limiter | pass | 12 passed, 0 failed (local run)\nnpm run test:e2e | not-run',
  blockers: 'E2E suite needs a seeded database not available in this session',
  nextAction: 'Run npm run test:e2e against a seeded DB, then add a 429 response test for /api/export',
  files: 'src/limiter.js\nsrc/routes/export.js\ntest/limiter.test.js',
  branch: 'feature/export-rate-limit', head: '3f2a9c1d8e7b6a5f4e3d2c1b0a9f8e7d6c5b4a39',
  staged: '', modified: 'src/routes/export.js', untracked: 'test/limiter.test.js',
};

function read() {
  const v = Object.fromEntries(FIELDS.map((f) => [f, $(f).value]));
  const raw = {
    objective: v.objective, nextAction: v.nextAction, decisions: lines(v.decisions), blockers: lines(v.blockers), files: lines(v.files),
    completed: lines(v.completed).map((l) => { const [text, ...e] = cell(l); return { text, evidence: e.join(' | ') }; }),
    tests: lines(v.tests).map((l) => { const [command, result, ...e] = cell(l); return { command, result: result || 'not-run', evidence: e.join(' | ') }; }),
  };
  const hasGit = v.branch || v.head || v.staged || v.modified || v.untracked;
  const git = hasGit ? { branch: v.branch, head: v.head || null, staged: lines(v.staged), modified: lines(v.modified), untracked: lines(v.untracked) } : null;
  return { raw, git };
}

function write(h) {
  const j = (a) => a.join('\n');
  const set = (o) => FIELDS.forEach((f) => { $(f).value = o[f] ?? ''; });
  set({
    objective: h.objective, nextAction: h.nextAction, decisions: j(h.decisions || []), blockers: j(h.blockers || []), files: j(h.files || []),
    completed: j((h.completed || []).map((c) => (typeof c === 'string' ? c : c.evidence ? `${c.text} | ${c.evidence}` : c.text))),
    tests: j((h.tests || []).map((t) => (typeof t === 'string' ? t : `${t.command} | ${t.result || 'not-run'}${t.evidence ? ' | ' + t.evidence : ''}`))),
    branch: h.git?.branch, head: h.git?.head, staged: j(h.git?.staged || []), modified: j(h.git?.modified || []), untracked: j(h.git?.untracked || []),
  });
}

let current = { h: null, md: '', prompt: '' };

function li(cls, text) { const e = document.createElement('li'); e.className = cls; e.textContent = text; return e; }

function render() {
  const { raw, git } = read();
  const h = buildHandoff(raw, git);
  const curHead = $('curHead').value.trim();
  const cur = curHead && h.git ? { ...h.git, head: curHead } : null;
  const v = validateHandoff(h, cur);
  const max = Number($('max').value);
  const badge = $('state'); badge.textContent = v.state.toUpperCase(); badge.className = `badge ${v.state}`;
  const ul = $('checks'); ul.replaceChildren();
  if (v.state === 'valid') ul.append(li('ok', 'All recorded fields present and evidenced (as claimed by you; not independently verified).'));
  for (const e of v.errors) ul.append(li('err', e));
  for (const s of v.stale) ul.append(li('err', 'Stale: ' + s));
  for (const s of v.incomplete) ul.append(li('warn', s));
  for (const s of v.warnings) ul.append(li('warn', s));
  if (curHead && !h.git) ul.append(li('warn', 'Enter Git metadata to compare against the current HEAD.'));
  if (v.state === 'invalid') { current = { h: null, md: '', prompt: '' }; $('preview').textContent = ''; $('resume').textContent = ''; $('budgetText').textContent = ''; return; }
  const md = renderMarkdown(h, { maxChars: max });
  $('preview').textContent = md.text;
  $('budgetText').textContent = `${md.chars} / ${max} chars${md.overflow ? ' — OVER BUDGET: shorten input (nothing is truncated for you)' : ''}`;
  const bar = $('budget'); bar.style.width = Math.min(100, (md.chars / max) * 100) + '%'; bar.className = md.overflow ? 'over' : '';
  if (md.overflow) ul.append(li('err', `Markdown is ${md.chars} chars, over the ${max} budget. Shorten items or raise the budget (max 8,000).`));
  const prompt = renderResume(h, $('target').value, v);
  $('resume').textContent = prompt;
  current = { h, md: md.text, prompt };
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function copy(text, btn) {
  const old = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch { btn.textContent = 'Copy failed'; }
  setTimeout(() => { btn.textContent = old; }, 1200);
}

FIELDS.concat(['curHead', 'max', 'target']).forEach((id) => $(id).addEventListener('input', render));
$('demo').addEventListener('click', () => { FIELDS.forEach((f) => { $(f).value = DEMO[f] ?? ''; }); render(); });
$('clear').addEventListener('click', () => { FIELDS.concat(['curHead']).forEach((f) => { $(f).value = ''; }); render(); });
$('import').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    if (f.size > 256 * 1024) throw new Error('file too large');
    const o = JSON.parse(await f.text());
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('not an object');
    write(o); render();
  } catch (err) { $('checks').replaceChildren(li('err', `Import failed: ${err.message}`)); }
  e.target.value = '';
});
$('copyMd').addEventListener('click', (e) => current.h && copy(current.md, e.target));
$('copyPrompt').addEventListener('click', (e) => current.h && copy(current.prompt, e.target));
$('dlMd').addEventListener('click', () => current.h && download('HANDOFF.md', current.md, 'text/markdown'));
$('dlJson').addEventListener('click', () => current.h && download('handoff.json', JSON.stringify(current.h, null, 2) + '\n', 'application/json'));
render();
