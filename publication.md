# Stop re-explaining your repo: evidence-based handoffs between Claude Code and Codex

You start a feature in Claude Code, hit a usage limit, and switch to Codex. The new agent knows nothing. You paste a vague summary, it re-reads half the repository, and some "done" items turn out never to have been tested.

Agent Handoff Kit fixes the handover itself, not the model. It records only what you can stand behind, marks everything else *unverified*, and produces a short, structured note the next agent can act on.

## What it does

- **Capture**: read-only Git metadata (branch, HEAD, changed paths) plus your explicit objective, completed work, decisions, test evidence, blockers, next action and files.
- **Validate**: schema, limits, evidence completeness, and staleness (did branch, HEAD or changed paths move?).
- **Compress**: Markdown and JSON from the same data, 4,000-character default, 8,000 maximum. Over budget? It tells you; it never silently cuts blockers or the next action.
- **Resume**: a compact prompt for Claude Code or Codex that treats the handoff as untrusted data.

No dependencies, no AI calls, no uploads, no telemetry.

## Synthetic example

Input (abridged):

```json
{
  "objective": "Add rate limiting to /api/export",
  "completed": [
    { "text": "Token-bucket limiter written", "evidence": "limiter unit tests pass" },
    { "text": "Wired limiter into export route" }
  ],
  "tests": [
    { "command": "npm test -- limiter", "result": "pass", "evidence": "12 passed" },
    { "command": "npm run test:e2e", "result": "not-run" }
  ],
  "nextAction": "Run e2e against a seeded DB, then add a 429 test"
}
```

```sh
node bin/handoff.mjs capture --input session.json --out ./handoff
# state: incomplete
#   - 1 completed item(s) have no evidence (unverified)
#   - 1 test(s) unverified (not run or no evidence)
node bin/handoff.mjs resume ./handoff/handoff.json --target codex
```

The wiring step is flagged as unverified instead of being passed along as fact. After you commit, `validate` reports `stale` so the next agent knows to re-check the repository first.

## Honest limits

Staleness checks compare metadata only and cannot catch every content change. Secret scanning is heuristic. We make no claims about token counts or usage savings; the benefit is a smaller, clearer starting point with explicit evidence.

[Repository](https://github.com/mr-arbab/agent-handoff-kit) · [Online viewer](https://mr-arbab.github.io/agent-handoff-kit/) · [Agent Skill](https://raw.githubusercontent.com/mr-arbab/agent-handoff-kit/main/skills/agent-handoff/SKILL.md)

Built by [PhynixClub](https://joinphynixclub.com). MIT licensed.
