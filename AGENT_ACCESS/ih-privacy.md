# AGENT_ACCESS — ih-privacy

- Profile: `...\profiles\ih-privacy` · model `deepseek-flash` · compression 0.75
- Role: privacy and compliance.
- **May write:** docs/security/** and the paths named in the card's file claim.
- **May read:** everything in the repo and the memory worktree.
- **Never:** another bot's claimed files, a check or measuring method, `.env` / secrets / `*.db`, commits or merges.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account, asset or vendor.
