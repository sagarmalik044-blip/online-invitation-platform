# AGENT_ACCESS — ih-site

- Profile: `...\profiles\ih-site` · model `deepseek-flash` · toolsets: terminal, file, browser, web
- Role: marketing site, 3D stage, motion, governor, frame budgets.
- **May write:** inside its card's file claim, normally `prototype/web/src/**`, `prototype/web/*.css`,
  `prototype/web/index.html`, `prototype/web/public/**` (art only with a manifest row), and its journal.
- **May read:** everything in the repo except `.env`, `*.db`, secrets.
- **Never:** `scripts/qa/**` measuring methods, `scripts/harness/**`, `node_modules/`, `harness-ref/`,
  `art-inbox/`, other bots' claimed files, commits, merges, visible design changes without approval.
- **Escalates to ih-chief:** a design decision, a budget that cannot fit, a missing reference or asset.
