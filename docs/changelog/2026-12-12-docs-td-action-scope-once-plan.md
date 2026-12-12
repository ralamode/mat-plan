# A plan for saving a weight, a practice or an athlete change with one sign-in and family check

- **Who it affects:** people working on the code. Nothing changes in the app yet.
  - Today ten of the app's saves check who is signed in, and which family they belong to, two to
    four times per tap, because the framework does not reuse the first answer inside a save.
  - The plan makes each of them check once, inside the one database call the save makes, the way
    the day page's ticks already do, in four small pull requests. Every message a person sees stays
    the same.
  - It weighs remembering the answer for the length of a save and rejects it: that would be a new
    cache keyed on a person, which nothing in the existing checks would see.
- **Plan:** [td-action-scope-once.md](../plans/td-action-scope-once.md).
