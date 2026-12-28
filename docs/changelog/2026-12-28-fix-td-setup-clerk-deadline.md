- **2026-12-28** — **The home page no longer waits minutes for a stalled sign-in service.**
  For a signed-in person with no group, the page asks the sign-in service (Clerk) for their account
  record, to read their verified email address, before it draws anything. If the service accepted the
  request and never answered, the page stayed on its loading state, Sign out included. Now it waits
  at most 5 seconds, then shows the same "No group" page as when the service is down. Create on the
  setup page gives up after the same time and says to try again; nothing is saved. A group member's
  page never makes this request. Roadmap: none moved.
