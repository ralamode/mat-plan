- **2026-12-24** — **BETA1-G1: the weight check before Put on is in shared code that Settings can load**
  ([plan](../plans/beta1-g1b-chunk-9-weights-screens.md)). The lists, their words and the double-tap
  grace moved to `components/weights-check/`, and the device's own day to `lib/local-day.ts`, neither of
  which loads zod. Nothing on screen changes. Restore's own weight check, next, shows the same lists.
