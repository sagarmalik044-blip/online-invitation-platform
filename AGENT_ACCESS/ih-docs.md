# AGENT_ACCESS — ih-docs

- Profile: `...\profiles\ih-docs` · model `deepseek-flash` · compression 0.75
- Role: documents and handover.
- **May write:** docs/orchestration/AGENT_COMMUNICATION_LOG.md and the paths named in the card's file claim.
- **May read:** everything in the repo and the memory worktree.
- **Never:** another bot's claimed files, a check or measuring method, `.env` / secrets / `*.db`, commits or merges.
- **Escalates to ih-chief:** any decision the baseline does not answer, any missing account, asset or vendor.
