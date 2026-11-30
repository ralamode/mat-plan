# A single value's Save keeps the editor until the saved value shows, and takes no typing meanwhile

Tech debt (both found by #835's UX panel; the maintainer assigned them to lane S, 2026-11-30).

- After a Save of a weigh-in or a practice, the editor now stays open in its saving look (the field
  read-only, the ✓ busy) until the saved value arrives, then closes onto a Change that names it.
  Before, it closed at once onto a Change naming the old value for the seconds a slow phone takes,
  and reopening there seeded the old number, whose re-save was refused as stale.
- A Save of the value already stored closes at once; another device's value arriving ends the hold.
- The field is read-only while a save is in flight or held, so typing in the gap is no longer lost.
