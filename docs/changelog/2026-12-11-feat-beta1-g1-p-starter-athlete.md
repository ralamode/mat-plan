# A program page opened from an athlete's day offers to put that athlete on it

Nothing a person sees changes yet: no page names an athlete until the starter's copy is wired. Once
it is, a parent who copies the starter from a child's empty day lands on the copy's program page with
"Put {name} on this program…", and the sheet opens with that child ticked and a line saying why.

- **2026-12-11** — `program-screen.tsx` takes `takeArrivalAthlete` and hands it to Put on
  (`put-on-dialog.tsx`, through `whos-on-it.tsx`) as `startedFrom`. Untrusted: it counts only for a
  candidate who is offered, not on the program and on no other one; anything else, an expired note
  and a reload show today's sheet. The child can be unticked: the prototype's lock (I-08) rests on a
  return to that day after Start (I-03), which is not built (UX review, 2026-12-11). Beta 1 crossing
  2, lane P's step (spec § Delta 7, decision 11).
