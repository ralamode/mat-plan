# The weekly sign-in check accepts Clerk's second protect-probe path

Production `/sign-in` started showing a second path for Clerk's bot-protection probe,
`/ins_<id>/c/<id>/probe` beside `/ins_<id>/probe` (run 46516664352, intermittent, from
`bootstrap.js:198`). It is the same known, expected `connect-src` refusal, so `isKnownProtectProbe` in
`apps/web/e2e/signin.drift.ts` now accepts both paths. The host stays anchored to
`*.client.protect.clerk.com`.

A new page-free test pins the filter with planted lines:

- **accepted:** both paths, and a recorded port;
- **still reported:** a foreign host, the Clerk host used as a prefix of a foreign one, a path other
  than the probe, and another directive.

The comment on zod's eval filter now says it matches the loaded page's origin (after the apex-to-`www`
redirect), which is why our own bundle on `www` is filtered, by design.
