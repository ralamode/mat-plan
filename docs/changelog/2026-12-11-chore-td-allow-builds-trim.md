# Two packages that no longer have install scripts may no longer run one

Tech debt. Nothing on the screen changes.

- `pnpm-workspace.yaml`'s `allowBuilds` now says `false` for `sharp` (Next's image optimizer) and
  `unrs-resolver` (the ESLint import resolver), where it said `true`. The locked versions, sharp
  0.35.6 and unrs-resolver 1.13.0, have no preinstall, install or postinstall script and no root
  `binding.gyp`: each ships its native binary as an optional platform dependency. A standing `true`
  would let a script a later release adds run on every install without anyone seeing it; `false`
  means it never runs.
- `false`, not a deleted entry: deleting a `true` entry makes the next install over an existing
  `node_modules` fail with `ERR_PNPM_IGNORED_BUILDS`, because pnpm remembers the package as allowed.
  That broke this PR's first Vercel preview, and would have broken production's cached install and
  every local checkout. A fresh install did not show it.
- Checked: `CI=true pnpm install --frozen-lockfile` passes fresh, over a tree installed with `main`'s
  config, and back on `main`'s config over this one. sharp still loads its prebuilt libvips and
  encodes an image; ESLint still resolves imports.
- The block's comment says when an entry is `true`, when it turns `false`, and why it is never just
  deleted. `lessons.md` gains the warm-install failure.
