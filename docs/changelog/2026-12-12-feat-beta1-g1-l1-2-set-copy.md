# An empty reps field can show the reps of the set before, ready for the day page to turn on

- **2026-12-12**: **BETA1-G1 chunk 3a L1-2: where a set's numbers came from (L4)**
  ([plan](../plans/beta1-g1-3a-day-page.md)). Once the page turns it on, a set whose reps field is
  empty shows the reps of the nearest logged set before it, muted, as the field's placeholder, and a
  line under the set table says which sets copy which ("Sets 3–4 copy set 2 (12). Change any that
  differ."). A ✓ on the empty field sends no reps: the server stores the copy and marks it copied.
  The logged cell then reads "as set 2" while set 2 still shows that number, "copied" otherwise,
  and the announcement says "copied from set 2" when nothing was typed. The copy follows the sets
  as they show, so a quick ✓ on set 3 while set 2 is still saving copies set 2's number. Nothing
  changes on the live page yet: the page turns it on in the same change that makes its writer
  copy, so what is shown and what is stored arrive together. The design preview shows it now.
