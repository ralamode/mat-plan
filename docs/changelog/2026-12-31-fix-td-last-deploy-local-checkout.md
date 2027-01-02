- **2026-12-31** — **The check that runs production's code on a new migration refuses a folder it can't restore.** Run by
  hand on a copied folder with no git checkout of its own, it replaced the folder's migration files and couldn't put them
  back. It now refuses before it changes anything there, and also when that folder holds files that git ignores or was told not to report.
  A test file whose tests are all skipped no longer counts as run
  ([plan](../plans/beta1-g2-cd5-last-deploy-run.md) § 1). CI was never affected: it always makes a fresh checkout.
  Roadmap: none moved.
