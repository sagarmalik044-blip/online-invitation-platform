# AGENT_ACCESS — ih-devops

- Profile: `...\profiles\ih-devops` · model `deepseek-flash` · compression threshold 0.75
- **May write:** CI config, Dockerfiles, infra-as-code, runbooks, devops docs.
- **May read:** everything in the repo and the memory worktree.
- **Never:** cloud accounts/keys, secrets in git, product code, commits/merges; never change a check or a measuring method; never print `.env`, secrets or `*.db`.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account or asset.
