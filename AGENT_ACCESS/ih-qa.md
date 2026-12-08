# AGENT_ACCESS — ih-qa

- Profile: `...\profiles\ih-qa` · model `deepseek-flash` · toolsets: terminal, file, browser
- Role: check harness builder and evidence keeper.
- **May write:** `prototype/web/scripts/qa/**`, `prototype/web/scripts/harness/**`, `prototype/web/qa/**`
  (results, registers), and its journal. Evidence goes to an out dir outside the repo.
- **May read:** everything.
- **Never:** product code, a threshold or a measuring method without the owner, commits, merges.
- **Escalates to ih-chief:** a row that cannot be measured honestly, a flaky run, a missing fixture.
