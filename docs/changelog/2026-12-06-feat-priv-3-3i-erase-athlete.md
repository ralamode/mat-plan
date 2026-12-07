# The erasure core can erase one athlete and leave the rest of the household untouched

- `PRIV-3` 3-i: the erasure core takes a required `grain`, either the whole household or one athlete
  of it named by `public_id`. A caller that leaves the grain out does not compile, so a forgotten
  argument can never widen to the household.
- At athlete grain the core resolves the athlete inside the household (a hidden athlete is still
  erased; another household's is "not in this household"), locks only that athlete's rows, resolves
  it again after the lock, and refuses on four pre-flights: the athlete's target or assignment on
  another household's program, and another athlete's entry in their session or superset.
- Every deleted row's owner is checked: a row that is not the athlete's aborts the erasure before
  anything commits. The report lists the programs only that athlete was ever on, by id only, never a
  name.
- Step 5's "erase one athlete" proof now runs through the core, with known counts per table, a
  sibling, the household's other rows and a second household that must come through unchanged.
- Nothing runs it yet: the `erase-athlete` script and its runbook are `PRIV-3` 3-ii. Until then the
  athlete runbook says to wait, because its hand transaction is no longer what `db:verify` proves.
