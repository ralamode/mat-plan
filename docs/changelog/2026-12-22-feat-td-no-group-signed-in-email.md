# The "No group for this account" screen says which account is signed in

- **Who it affects:** a person signed in with an account that is in no group. The screen said "this
  account" without naming it, so someone who picked the wrong Google account could not see that.
- **What changes:** under the heading, the home screen (`/p`) now reads "Signed in as" and the
  address. Sign out's description names it too, for a screen reader.
- **Where the address comes from:** Clerk's own session in that person's browser, which the page
  already loads for Sign out. Our server does not read it for this, and it is not stored or logged.
- **Tests:** `signed-in-as.test.tsx` (the primary address, and an empty line while there is none) and
  `sign-out.test.tsx` (the description). `/design/tokens` holds a long address for the 360px check.
