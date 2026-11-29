# After a clear, the old editor no longer stays typeable until the new form arrives

Tech debt "After Clear on the Life row, the old editor stays on screen until the new form arrives"
(row 82). On a slow phone a clear's result arrives seconds before the revalidated page, and in that
gap the practice (or bodyweight) editor stayed open with focus in its field: a number typed then was
thrown away, or refused against the row just cleared.

- `SingleValueAmend` now shows a non-interactive "Cleared" in the editor's place as soon as a clear
  succeeds, keeps the section's Collapse held, and moves focus only to the form that replaces the
  row. The visible "… cleared. It was …" line is unchanged.
- The row drops its done tint while it says "Cleared", so it never looks logged and cleared at once.
- UX panel before implementation (one reviewer, three sub-lenses): option (b) chosen over an empty
  slot (reads as logged) and a disabled form (reads as frozen). Two adjacent gaps it found are filed
  in `docs/tech-debt.md`.
