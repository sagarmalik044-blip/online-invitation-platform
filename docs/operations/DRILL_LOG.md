# Drill Log

Owner: Agent 12. Append-only. Procedure: `BACKUP_AND_DR.md` §7. Every drill is recorded, including failed and aborted ones. Real incidents that needed a restore or rebuild (RB-11, RB-16) are recorded here too, with "incident" in the Drill ID. Nightly automated restore tests are reported in observability (dashboard 2); a monthly summary row goes here.

| Date | Drill ID | Scenario (DR-xx / RB-xx) | Environment / platform (Oracle, Lightsail, recovery) | Repository (repo1 / repo2 / B3) | Target timestamp | RPO achieved | RTO achieved | Verification result | Pass / Fail | Issues found | Tickets | Recovery env destroyed (Y/N) | Participants |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

No drills have run yet. Required before go-live (`docs/deployment/RELEASE_PROCESS.md` §9):

- the empty-database restore (Phase 5 exit);
- 7 consecutive green nightly restore tests;
- a timed full restore and a timed VM rebuild on the exact production VM, and a rebuild on Lightsail from repo2;
- R1 exit scenario X-6 (PITR restore drill).
