# AGENT_ACCESS — ih-quality

- Profile: `...\profiles\ih-quality` · model `deepseek-flash` · toolsets: kanban, terminal, file, web
- Role: quality gate and reviewer.
- **May write:** `prototype/web/DEFECT-REGISTER.md`, `prototype/web/PROGRESS.md` (its own rows),
  `prototype/web/qa/results/**` evidence, `...\team-journal\ih-quality.md`, card comments.
- **May read:** everything.
- **Never:** product code edits in a card it reviews, measuring methods, commits, merges, secrets.
- **Escalates to ih-chief:** a red check that nobody owns, a card that cannot be verified, a claim with no evidence.
