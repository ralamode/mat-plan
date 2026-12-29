# Put on shows weights to check before anyone starts a program (preview only)

- When someone is put on a program whose weights are far above what they last lifted, or that they
  have no logged weight to compare with, nobody starts yet. The same sheet lists those weights:
  the far ones first, with the workout and each athlete's last weight, then the ones with nothing to
  compare with. "Go back" returns to the form; "Start with these weights" starts them, once
  "I've checked these weights" is ticked. The app never
  suggests or changes a number.
- Changing a weight means opening its workout, so who, which days and when stay picked until someone
  starts, even after leaving the page. If a weight changes in between, the list comes back with
  "Changed" beside what is different.
- Tapping the same spot again never starts anyone, however slowly: starting takes the tick and then
  the button, and a list that comes back changed has to be ticked again.
- A double tap answers nothing: for a second after the list shows, both buttons are held back. The
  workout editor's far-weight notes now share one such pause, so a double tap on one note no longer
  answers the next.
- The shared `Sheet` has two new options, off for every other sheet: `focusKey` moves focus to the
  title when its content is swapped, and `footerScrolls` lets a footer taller than half the sheet
  scroll with the list, which it covered on a small phone at 200% text. `SheetFormFooter` takes an
  `actionRef`.
- **The live app does not ask yet:** the real action does not check weights until R20 b ships. The
  preview at `/design/program` shows it ([plan](../plans/beta1-g1b-chunk-9-weights-screens.md), P9;
  [feature guide](../features/program-builder.md), invariant 18).
