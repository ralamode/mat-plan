# The rules for a moved workout and for dated weekdays are written into the two ADRs

BETA1-G1 chunk 0, step 0b-i ([plan](../plans/beta1-g1-chunk-0-contract.md) → PR 4). Docs only:
nothing is stored, built or shown.

- **[ADR 0007](../decisions/0007-scheduling-model.md) gains Amendment 6,** proposed and not yet
  signed. An athlete's weekday rows carry the period they hold for, so changing the days never
  changes a past day's list. A move is a stored fact keyed by its workout occurrence, with at most
  one active destination. Dueness is decided per workout at read time. A ✓ and a schedule write for
  one athlete share one lock. The way back from a move or from Change days is the same write again.
  No verdict is final while a move the window still allows could change that day's due set, and an
  excused day still needs a reason until `MOT-1` amends that. A move is not an excusal record: the
  day it left has nothing due, which is neutral.
- **[ADR 0010](../decisions/0010-api-transports.md) gains a dated Delta.** It places the seven new
  actions in §1's table, states what a repeated request answers at G1 and the stored fact each
  answer rests on, bounds a schedule write that changes nothing, and adds three rules a later
  out-of-order transport must keep.
- **[architecture.md](../architecture.md) §2j** draws the states of a moved workout's rows.
- **The Daily Five's definition and the `ONB-2` row name roles, not a person.** The row's status
  now says the definition ships as a starter a household copies, and is still not confirmed.
