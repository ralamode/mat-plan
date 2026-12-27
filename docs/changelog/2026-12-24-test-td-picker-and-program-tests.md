- **2026-12-24** — **The exercise picker's other two test files start each opening with the sheet
  shut, and a program page test no longer depends on timing**
  ([guide](../features/movement-picker.md)). Four tests opened a sheet that was already open; each
  file's "open" step now fails when that happens. The program page's "same message twice" test
  waited for a moment that a busy machine can skip altogether; it now steps the animation frames
  itself. Tests only.
