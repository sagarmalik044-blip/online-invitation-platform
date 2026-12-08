# AGENT_ACCESS — ih-media

- Profile: `...\profiles\ih-media` · model `deepseek-flash` · compression 0.75
- Role: media pipeline.
- **May write:** apps/api/src/media/** and the paths named in the card's file claim.
- **May read:** everything in the repo and the memory worktree.
- **Never:** another bot's claimed files, a check or measuring method, `.env` / secrets / `*.db`, commits or merges.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account, asset or vendor.
