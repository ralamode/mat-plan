# A critical advisory in `vite` no longer reaches the production dependency tree

- `vite` 8.3.5 had a critical advisory (GHSA-p4f5-76q4-ffq7, published 2026-12-16): a vite dev server
  exposed to the network permits remote code execution. It reaches the production tree through
  `@sentry/nextjs` > `@sentry/cloudflare`, and the production audit failed `quality` on every PR.
- The existing pnpm override's floor moves from `>=8.1.6` to `>=8.3.7`, and is capped `<8.4.0` this
  time, so `vite` resolves 8.3.8 (published 2026-11-11). The vulnerable code is `rolldown`'s native
  binary, and 8.3.8 fixes it with a patch on the `rolldown` line already in use. Every 8.4 release
  moves `rolldown` to a new minor, and 8.4.3 and 8.4.4 were one and two days old, inside the 7-day
  cooldown the repo applies to Dependabot's minor and patch bumps. The cap is lifted in its own PR
  once a reviewed 8.4 release is past that cooldown, or sooner if `vitest` or Sentry needs 8.4.
- The real-world exposure was nil: no vite dev server runs in CI, on Vercel or in production, and
  the test runner starts no listening server. A critical advisory never qualifies for an audit
  exception, so the version moves anyway.
- `rolldown` moves from 1.2.15 to 1.2.19 with it. The lockfile gains its WebAssembly binding and
  that binding's five runtime packages, which install only on a `wasm32` CPU: nothing on macOS,
  Linux, CI or Vercel installs them.
- Nothing in the app changes.
