# A test keeps the sign-in screen's text out of every page, and stale test and comment details are corrected

- A new test fails if anything other than the sign-in page reads that screen's text. A read from code
  that runs in the browser would make every page download it, by too little for the bundle-size check
  to notice.
- Two home page tests described a signed-in person's group with a state the app does not have
  (`member`). They now use the real one (`resolved`).
- Three notes on how closing a sheet returns focus cited an older version of the focus library. They
  were re-read against the installed 1.3.4 and still hold. `docs/lessons.md` keeps the old citation
  for now.
- The edge error-reporting config's comment said it covers `proxy.ts`. The proxy runs on Node, so it
  does not. The comment now says so, and that an error thrown in the proxy is not reported to Sentry
  at all today.
- Tests and comments only. No behaviour changes.
