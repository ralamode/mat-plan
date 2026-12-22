# The Sign out hint on the "No group for this account" screen no longer names a group

- **Who it affects:** a person signed in with an account that is in no group. The line under Sign out
  said "Getting back in needs the Google account linked to this group", on a screen whose heading says
  there is no group.
- **What changes:** on that screen only, the line now reads "Signing out ends this session on this
  device. It doesn't sign you out of Google." The picker's two other states keep the old line.
- **Why that wording:** signing out of the app leaves the browser signed in to Google, so the next
  "Sign in with Google" can pick the same account again. The line says so, and does not promise a
  choice of account, which depends on the browser.
- **Test:** `onboarding-copy.test.ts` pins which line each state gets, and that the no-group line
  names no group and promises no other account.
