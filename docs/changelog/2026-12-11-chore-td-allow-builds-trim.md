# Two packages that no longer have install scripts lose their permission to run one

Tech debt. Nothing on the screen changes.

- `pnpm-workspace.yaml`'s `allowBuilds` no longer lists `sharp` (Next's image optimizer) or
  `unrs-resolver` (the ESLint import resolver). The locked versions, sharp 0.35.6 and unrs-resolver
  1.13.0, have no preinstall, install or postinstall script: each ships its native binary as an
  optional platform dependency. A standing permission for a script that does not exist would let a
  later release add one and have it run on every install without anyone seeing it; unlisted, pnpm
  refuses it and CI's install fails instead.
- Checked on a fresh `CI=true pnpm install --frozen-lockfile`: it passes with no ignored builds;
  dropping `esbuild` as well fails with `ERR_PNPM_IGNORED_BUILDS` naming only esbuild's three
  versions, so the refusal is live and neither removed package is in it. sharp still loads its
  prebuilt libvips and encodes an image, and ESLint still resolves imports.
- The block's comment now says when an entry belongs there and when it comes out, and
  `lessons.md`'s pnpm entry says the same.
