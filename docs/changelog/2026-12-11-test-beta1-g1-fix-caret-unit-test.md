# The unit test for "Fix the number" on a first weigh-in can now fail if the cursor is left in the wrong place

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** after a far-off weigh-in, "Fix the number" puts the cursor back at the end of the weight
  field. The unit test for the first weigh-in checked that, but the test browser already leaves the
  cursor at the end after typing, so the test passed even with the line that moves the cursor
  deleted.
- **What changed:** the test moves the cursor to the start of the field before pressing "Fix the
  number", the way the test for the same button on a weigh-in's Change already did. With the cursor
  line deleted it now fails.
