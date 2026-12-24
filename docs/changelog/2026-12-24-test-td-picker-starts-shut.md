- **2026-12-24** — **Every movement picker test now starts with the sheet shut**
  ([guide](../features/movement-picker.md)). Most of them used to start with it already open, from a
  history entry an earlier test left, so a test about opening the sheet could pass without opening it.
  The tests' shared "open" step now fails if the sheet is open before the tap, or still
  shut after it. Tests only.
