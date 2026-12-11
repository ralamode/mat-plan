# The side list's browser test waits for the page itself, and no longer passes on a run that cannot tell

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** the browser test that checks the side list of athletes keeps its place through a switch
  had two gaps. It waited for the network to go quiet as a sign the page was ready, so on a slow
  machine it could scroll the list before the page could remember the scroll, and fail for that
  reason alone. And on the rare run where another test had given an athlete a very long name, its
  strict check passed even if the list stopped remembering its place, because a remembered place
  and a freshly revealed row then land on the same spot.
- **What changed:**
  - The switch test starts on an athlete whose row is below the fold and waits for the list to
    reveal it. That happens in the same step that starts remembering the list's scroll, so it is the
    page's own sign that it is ready.
  - The strict check runs only when the athlete's row is shorter than the list. Otherwise the test
    checks only that the row is in view, and notes why on the run.
