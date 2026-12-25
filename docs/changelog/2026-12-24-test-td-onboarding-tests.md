# Tests for the group setup page on Home

- When an invited adult reloads Home's data while setting up a group, the name they typed and the
  attempt's id both stay. A test now pins that. Before, a change that reset the form on every
  refresh passed.
- The setup page is now tested to show none of the "no group for this account" explanation.
- The setup and starter program tests that check where focus lands no longer poll for it. The
  answer, its render and the focus move all finish before the check, so timing plays no part.
- Checked by breaking it: the page and both screens were changed eleven ways in turn, and at least one
  test failed each time. No product code changed.
