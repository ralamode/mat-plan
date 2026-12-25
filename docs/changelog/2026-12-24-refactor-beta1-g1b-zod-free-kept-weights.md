- **2026-12-24** — **BETA1-G1: a light page can show the weights to check without loading the validation library**
  ([program-contract.md](../features/program-contract.md), invariant 46). What the lists of weights need
  (the outcomes, the entry that keeps a weight, how many one request takes, the days between two dates) moved to modules that load no
  zod, and `@mat-plan/shared/values` exports them. Settings will use them to ask before a restore. A move
  only: every old import still works, and nothing a person sees or a client sends changes.
