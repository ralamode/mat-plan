- **2026-12-24** — **BETA1-G1: the forms that restore an athlete will share one definition of the weights kept**
  ([program-contract.md](../features/program-contract.md), invariant 46). The form field's name, what
  writes it and what reads it are now in one module a client component can import. What is sent does not
  change, and no screen uses it yet. The spec's § Delta 11 also says which rows a repeated "Remove the
  weight" looks through: those under a hidden set count too, so a late repeat that arrives after the
  set was ticked again doesn't remove the weight a second time.
