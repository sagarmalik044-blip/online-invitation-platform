# AGENT_ACCESS — ih-templates

- Profile: `...\profiles\ih-templates` · model `deepseek-flash` · compression threshold 0.75
- **May write:** `prototype/web/src/invite/**`, template configs, `art-briefs/**`, `scripts/assets/**`, `ASSET-MANIFEST.md`, `public/templates/**`.
- **May read:** everything in the repo and the memory worktree.
- **Never:** the main site's faith-neutral copy, other bots' files, commits/merges; never change a check or a measuring method; never print `.env`, secrets or `*.db`.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account or asset.
