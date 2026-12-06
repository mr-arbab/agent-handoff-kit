# Distribution checklist

Nothing below has been done. URLs are intentionally not filled in; add them only after each step is real.

## GitHub
- [ ] Create public repo; push `main` (the local handoff output in `handoff/` is gitignored)
- [ ] Add description, topics (`claude-code`, `codex`, `agent-handoff`), MIT license detected
- [ ] Tag `v0.1.0`; create release notes from README limitations section
- [ ] Run `npm test` on a clean clone (Node 20 and current LTS)

## GitHub Pages
- [ ] Settings → Pages → deploy from `main` / `/docs`
- [ ] Open the live URL; load demo, import `examples/session.json`, copy, export
- [ ] Real-browser check (desktop + mobile width); confirm no network requests in DevTools
- [ ] Update README with the verified Pages URL

## skills.sh
- [ ] Confirm current submission process on skills.sh
- [ ] Submit `skills/agent-handoff/SKILL.md` (frontmatter valid, ≤350 words)
- [ ] Verify it installs and loads in Claude Code and Codex

## PhynixClub
- [ ] Publish `publication.md` as an article (add real repo and tool URLs)
- [ ] Add the tool to PhynixClub Explore
- [ ] Add the article and tool pages to the Sitemap
- [ ] Add the article to the RSS feed; validate the feed
- [ ] Check canonical URLs and social preview
