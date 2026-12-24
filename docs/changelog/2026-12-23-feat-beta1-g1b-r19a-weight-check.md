# Saving a workout can ask about a weight far above what an athlete last lifted (shapes and preview only)

- A workout save now has an answer that means "nothing was saved, look at these weights first". It
  lists each new or changed weight that is far above what someone on the program last lifted, with
  that last weight and its day. The person fixes the number or keeps it, and saves again.
- What counts as far is written once: more than twice the last weight and more than 20 lb (9 kg)
  above it, or, for a weight held in each hand or on each side, twice the last weight. While no
  workout says which kind a weight is, either one asks.
- It compares with the heaviest set of the athlete's latest day that has one, in pounds or
  kilograms. It never suggests a number and never changes one.
- **Nothing changes in the app yet.** The preview's stand-in runs the check; the real save does not,
  and no screen asks for it. Those are the next two pieces of
  [the weights screens' plan](../plans/beta1-g1b-chunk-9-weights-screens.md) (R19).
- The pounds-to-kilograms factor moved from the bodyweight export to the shared units module, so the
  export, the weigh-in screen and this check use one conversion. The numbers they show are unchanged.
