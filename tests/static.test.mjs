import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('static viewer assets exist, are local-only and consistent', () => {
  for (const f of ['docs/index.html', 'docs/app.mjs', 'docs/styles.css', 'docs/core.mjs']) assert.ok(existsSync(f), f);
  const html = readFileSync('docs/index.html', 'utf8'), app = readFileSync('docs/app.mjs', 'utf8');
  assert.match(html, /app\.mjs/); assert.match(html, /styles\.css/);
  assert.match(app, /from '\.\/core\.mjs'/);
  for (const t of [html, app, readFileSync('docs/styles.css', 'utf8')]) assert.ok(!/https?:\/\/(?!joinphynixclub\.com)/.test(t.replace(/https?:\/\/www\.w3\.org[^"']*/g, '')), 'no external resources');
  assert.ok(!/innerHTML|insertAdjacentHTML|eval\(|fetch\(|XMLHttpRequest|sendBeacon/.test(app), 'untrusted text rendered as text only; no network');
  for (const id of ['objective', 'preview', 'resume', 'budget', 'state']) assert.ok(html.includes(`id="${id}"`), id);
});

test('SKILL.md has frontmatter and at most 350 words', () => {
  const s = readFileSync('skills/agent-handoff/SKILL.md', 'utf8');
  assert.match(s, /^---\nname: agent-handoff\ndescription: .+\n---\n/);
  assert.ok(s.split(/\s+/).filter(Boolean).length <= 350);
});
