- **2026-12-14** — **The sign-in screen and the privacy notice no longer describe a waitlist that
  has closed.** The maintainer moved production sign-up back to invitation only, so Clerk's card no
  longer offers "Join waitlist" (issue #1084). The sign-in screen drops the line that disclosed that
  link, and its invitation line now names the Google account whose address was invited, not "this
  household". The notice gains a dated section: the waitlist is closed, an entry made before it
  closed is still held by Clerk under the same rule and can be removed on request, and a refused
  sign-in still passes Google's consent screen first. Its Clerk and retention rows, the inventory
  (§7/§8 and its re-read log), the runbook's access-mode record and "Clear the waitlist", and
  PURGE-1's row (whose waitlist half may no longer be needed; the maintainer decides) say the same.
  The weekly sign-in drift check now expects three links on the card, not four, and drops the
  "Join waitlist" exception.
