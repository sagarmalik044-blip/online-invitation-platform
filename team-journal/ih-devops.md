# ih-devops — journal (append-only)

Newest last. One entry per finished card: card id, what changed, the command that proved it, what is next.

## 2026-12-08 — created
- Profile created from `default` by ih-chief. SOUL and AGENT_ACCESS in place. No card run yet.

## 2026-12-08 — t_880297b9 P5-B local environment probe
- Read-only probe complete; nothing installed, no config changed, no service started/stopped, no commit.
- Measured: Node v24.13.1, npm 11.8.0, pnpm 10.29.2, Python 3.14.9 / py 3.12.1, git 2.56.1, rg 15.2.0; psql/postgres, docker, jq, make/gcc missing. WSL2 Ubuntu installed/stopped; 16 GB RAM; C: 128 GB free.
- Postgres 17.12 user-local via EDB binaries zip (368.4 MiB, SHA-256 6ae24657…04ef4) is viable without admin; not executed (card read-only).
- Phase 5 readiness: Prisma 7.10.1 + adapter-pg needs PG; edge cache real test needs owner Cloudflare; queue needs Memurai/Valkey; auth email/password needs PG, Facebook needs owner app.
- Next: spike cards after chief/owner go-ahead. No repo files changed; no commits.

## 2026-12-08 — t_880297b9 addendum (what is inside WSL2)
- Stale cron `SHURU` notice: the card was already completed by run 4 (20:31). Re-ran the read-only pass and posted
  one `ADDENDUM` comment with the one thing the report lacked — the WSL2 distro's contents, measured with `wsl -e bash -lc`.
- Measured: Ubuntu 26.04 LTS · PostgreSQL 18.4 + `initdb`/`pg_ctl` at `/usr/lib/postgresql/18/bin` · Redis 8.0.5 ·
  `dockerd` present but `/var/run/docker.sock` absent and no systemd · passwordless `sudo` · Node 22.22.3 (below the
  repo's `node >=24 <25`) · 16 CPUs, 7 GB RAM, 874 GB free.
- Consequence for the spikes: DB + queue need 0 bytes of download via WSL; still unverified at start (read-only card).
- Open for ih-architect/ih-chief, not decided by me: `ENVIRONMENTS.md` targets PostgreSQL 17, WSL ships 18.4 — pin 17 or amend.
- Nothing installed, no config changed, no service started, no commit.
