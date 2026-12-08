# AGENT_ACCESS — ih-api

- Profile: `...\profiles\ih-api` · model `deepseek-flash` · compression threshold 0.75
- **May write:** the backend app (`apps/api/**` or the monorepo path the architecture card fixes), its tests.
- **May read:** everything in the repo and the memory worktree.
- **Never:** frontend, canonical API paths, tables/enums, live keys, commits/merges; never change a check or a measuring method; never print `.env`, secrets or `*.db`.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account or asset.
