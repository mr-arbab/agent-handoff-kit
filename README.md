# Agent Handoff Kit

**Start in Claude. Continue in Codex.** A small, evidence-based toolkit by [PhynixClub](https://joinphynixclub.com) for moving work between coding agents without rediscovering the repository. Node 20+, zero dependencies, zero AI APIs, no telemetry.

[Repository](https://github.com/mr-arbab/agent-handoff-kit) · [Online viewer](https://mr-arbab.github.io/agent-handoff-kit/) · [Agent Skill](https://raw.githubusercontent.com/mr-arbab/agent-handoff-kit/main/skills/agent-handoff/SKILL.md) · [PhynixClub Explore Resource](https://joinphynixclub.com/explore/p/5273cd8d-0aa7-44ff-9744-2d16200c51b4)

## Quick start

```sh
node bin/handoff.mjs capture --input examples/session.json --out ./handoff
node bin/handoff.mjs validate ./handoff/handoff.json
node bin/handoff.mjs resume ./handoff/handoff.json --target codex   # or: --target claude
npm test
```

`capture` writes `HANDOFF.md` and `handoff.json` from the same data. It refuses to replace existing output unless you pass `--overwrite` (or confirm interactively).

## CLI

| Command | Purpose |
|---|---|
| `capture --input f.json [--out dir] [--max-chars 4000] [--overwrite] [--no-git]` | Record your notes plus read-only Git metadata. |
| `validate handoff.json [--no-git]` | Report `valid`, `incomplete` or `stale`. |
| `resume handoff.json --target claude\|codex` | Print a compact continuation prompt. |

Exit codes: `0` ok/valid · `1` usage or I/O · `2` invalid · `3` incomplete · `4` stale · `5` over budget (nothing written) · `6` output exists.

Input fields (`examples/session.json`): `objective`, `completed[{text,evidence}]`, `decisions`, `tests[{command,result,evidence}]`, `blockers`, `nextAction`, `files`.

## Cross-agent workflow

1. In the first agent, ask it to write `session.json` from facts it observed (the skill in `skills/agent-handoff/SKILL.md` does this), then run `capture`.
2. In the second agent, run `resume --target <agent>` and paste or let it read the prompt. It re-checks `git status` and `git log -1` itself.
3. If the repository moved on, `validate` reports `stale` and the prompt says so.

## Browser builder

`docs/index.html` is a static page (serve `docs/` with GitHub Pages; no build step). It shares `docs/core.mjs` with the CLI. You enter or import Git metadata manually; it never inspects a repository. Preview, budget meter, continuation prompt, copy and export are included. All processing is local.

## Privacy

- Git access is read-only with fixed arguments (no shell): branch, HEAD, and changed paths. No file contents, no diffs, no absolute paths.
- Never reads agent session logs, environment variables for credentials, credential stores, home-directory files or other repositories.
- Sensitive-looking paths (`.env*`, keys, `.ssh/`, credentials) are excluded and counted.
- Notes are scanned for likely secrets and absolute paths; you get a warning.
- Nothing is uploaded, committed or modified. Handoff text is untrusted data: resume prompts fence it and tell the agent not to execute it.

## Limitations

- **Stale detection compares metadata only** (branch, HEAD, changed-path lists). It cannot detect further edits to already-modified files or other content changes. It is not repository verification.
- Evidence is what you recorded. The toolkit never infers completed work or passing tests; missing evidence is marked unverified, and recorded evidence is not independently checked.
- Secret detection is heuristic and incomplete. Review output before sharing.
- Markdown budget is characters (default 4,000, max 8,000), not tokens. Over-budget input is rejected, not truncated. No token or usage-saving claims are made.
- The project owner manually verified the browser workflow in Chrome. The deployed viewer HTML, JavaScript and CSS match the checked local version.

## License

MIT
