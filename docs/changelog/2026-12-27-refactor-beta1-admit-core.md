# The rules for admitting a family move to a place the app can call

- The command that admits a family by hand still prints every line it printed before. Its rules now
  live in the database package, so the admit page planned next runs the same ones.
- A plain admit now refuses an address with no dot after the `@` (`ann@gmail`), before asking Clerk.
  Removing or replacing an address stored before this rule still works.
- The app's way to take the admit lock is ready, though no page uses it yet: it and the command
  shut each other out, and a lost database connection or a slow Clerk call ends in "not sure", and trying
  again finishes the admission without a second email.
