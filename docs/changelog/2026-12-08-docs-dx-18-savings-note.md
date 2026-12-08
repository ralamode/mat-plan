# The mutation-proof savings plan is closed: its second PR is not needed

Docs only; CI does not change.

- **2026-12-08** — **DX-18 savings plan closed** ([plan](../plans/dx-18-mutation-savings.md)). Its
  first saving shipped as #738 (a catalog-only PR skips the mutation proof). The second, a PR that
  only touches a patch's target outside the packages runs just that patch, was re-measured before
  building: of 130 merges since 2026-11-24 it would have spared two, both runbook-only, and #942
  removed the runbook's patch today, so a runbook-only PR already runs none. It is not built.
