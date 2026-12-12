# A revised plan for keeping what was typed when the add or rename form is refused before the page loads

- **Who it affects:** people working on the code. Nothing changes in the app yet.
  - On a slow phone, a parent can tap Add or Save before the page's scripts load. If the answer is a
    refusal (a duplicate name, a missing choice, a full household, or a name changed elsewhere), the
    form comes back blank and nothing points to the message.
  - The plan's second version answers the first version's review: the server echoes back what was
    typed on named refusals only, the browser's own `autofocus` shows the refusal before the scripts
    load, loading the scripts never pulls focus out of a field, and Restore answers without scripts.
  - It also closes a gap the first version missed: an early "this name was changed elsewhere" answer
    must keep its confirm step, or the echoed name could overwrite the newer one with a plain Save.
- **Plan:** [td-unhydrated-refusal.md](../plans/td-unhydrated-refusal.md).
