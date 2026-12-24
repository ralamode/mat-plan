# The add and rename athlete forms keep focus, and stop pointing at a warning, when the name is edited before the page loads

- Both forms work before the page has loaded: a refusal comes back as the page itself, and once the
  page loads, focus or a short spoken line ("Not saved. Check the message on this form.") points the
  parent at it.
- If the parent changed the name so the "looks like another athlete" warning no longer applied, and
  had moved onto one of the warning's buttons, the warning disappeared as the page loaded and took
  keyboard focus with it. Focus now moves to the name field, after the warning has gone, so the field
  is not read out with the old warning. If nothing had focus, the warning is no longer focused and
  read out just before it disappears.
- The spoken line now lasts only while something it points at is still on the form. It used to stay
  under Save on the rename page after the warning had gone, and on the add form it could point at a
  "choose a kind" error the parent had already fixed by choosing one. Once it goes, it does not come
  back.
- New tests: the rename form keeps comparing against the newer stored name after a "someone else
  renamed them" answer followed by a duplicate warning, and the tests that check the warning before
  the page loads now use the warning's shared wording instead of a fragment of it.
