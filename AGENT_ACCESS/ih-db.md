# AGENT_ACCESS — ih-db

- Profile: `...\profiles\ih-db` · model `deepseek-flash` · compression threshold 0.75
- **May write:** `docs/database/**`, `prisma/**`, migrations, the DB spike; local Postgres only.
- **May read:** everything in the repo and the memory worktree.
- **Never:** product code outside the data layer, any shared database, commits/merges; never change a check or a measuring method; never print `.env`, secrets or `*.db`.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account or asset.
