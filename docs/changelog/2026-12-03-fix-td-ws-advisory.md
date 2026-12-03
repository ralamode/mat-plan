# A high advisory in `ws` no longer reaches the production dependency tree

- `ws` 8.21.1 had a high memory-exhaustion advisory (GHSA-37g9-w4hg-h9qr, published 2026-12-01): a
  peer could make it queue unbounded automatic pong replies. It reached the production tree as
  `@vercel/functions`' optional peer, and the production audit failed `quality` on every PR.
- A pnpm override keyed to the vulnerable 8.x releases (`ws@>=8.0.0 <8.23.0` → `>=8.23.0 <9`) leaves
  any other major alone. Its effect today is that `ws` is no longer installed at all: nothing else
  provides the optional peer, and the app never loads `@vercel/functions/websocket`, the only code
  that imports it.
- If a later dependency brings `ws` back, it resolves 8.23.0 or newer. That release line was
  reviewed before adoption: no dependencies, no install script, only Node built-ins newly required.
- Nothing in the app changes.
