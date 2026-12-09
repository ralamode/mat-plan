# The mutation-proof savings plan is closed: its second PR is not needed

Docs only; CI does not change.

- **2026-12-08** — **DX-18 savings plan closed** ([plan](../plans/dx-18-mutation-savings.md)). Its
  first saving shipped as #738 (a catalog-only PR skips the mutation proof while nothing in
  `packages/db` reaches the catalog data); since #703 a `db:verify` proof does, so the last batch
  (#824) ran the proof in full, as designed. The second, cutting a PR whose only trigger is a patch's
  target outside the packages down to that one patch, was re-measured before building: of 130 merges
  since 2026-11-24 it would have narrowed one (#885, a runbook edit), and #942 removed the runbook's
  patch today, so such a PR already runs none. It is not built. Found on the way: an inert
  `.github/` file (`SECURITY.md`, the PR template) still runs every patch.
