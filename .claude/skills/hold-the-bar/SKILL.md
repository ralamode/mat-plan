---
name: hold-the-bar
description: Catch a mat-plan change that reached green by quietly lowering the quality bar — a new suppression (@ts-ignore, eslint-disable, squawk-ignore, gitleaks:allow), a skipped, deleted or thinned test, a stub or swallowed error, or an edit to the bar itself (AGENTS.md, the DoD, CI workflows, lint/ts/test configs). Run it whenever a red check just turned green, before every PR (ship-pr calls it), or when the user asks "did we cut any corners?".
---

# Hold the bar

The bar is already written down, in [AGENTS.md](../../../AGENTS.md) and
[docs/definition-of-done.md](../../../docs/definition-of-done.md). This skill doesn't add a
CONSTRAINTS.md file. It watches the diff for the cheapest road to green: agents rarely craft clever
loopholes, they just silence the thing that is red. The mechanical part is a script and a CI gate;
this skill is the part a person or agent still has to judge.

Adapted from `constraint-driven-development` in
[addyosmani/agent-skills](https://github.com/addyosmani/agent-skills).

## Run it

```bash
node .github/scripts/hold-the-bar.mjs              # vs a stacked PR's base, else origin/main; uncommitted edits included
node .github/scripts/hold-the-bar.mjs <base-ref>   # e.g. HEAD~3
node .github/scripts/hold-the-bar.mjs --committed  # commits only (what the pre-push hook runs)
```

**It is also a gate:** CI's `quality` job runs it on every pull request, and the pre-push hook on
your branch's commits. Running it yourself first only saves a round trip. Changed the script? Run
its self-test, `bash .github/scripts/hold-the-bar.test.sh`. Plan and evidence:
[dx-hold-the-bar-script.md](../../../docs/plans/dx-hold-the-bar-script.md).

Exit `1` means a failure, which is fixed in the diff (there is no label to skip it). Exit `0` may
still print warnings, each also an annotation on the PR in CI:

| Finding                                                                                                                                        | Result | What to do                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New suppression (`@ts-ignore`/`-expect-error`/`-nocheck`, `eslint-disable`, coverage ignore, `squawk-ignore`, `gitleaks:allow`) with no reason | fail   | Fix the cause. If it is truly justified, write why after the directive (`eslint-disable-next-line rule -- why`) or on the line directly above. `squawk-ignore`'s reason is always above, and the ignore stays _directly_ above its statement (lessons.md). |
| `.only` / `fit` / `fdescribe`                                                                                                                  | fail   | `.only` never ships.                                                                                                                                                                                                                                       |
| `.skip` / `.fixme` / `.skipIf` / `.runIf` / `xit` with no reason                                                                               | fail   | A comment on the line or above saying why, and a backlog row; or Playwright's `test.skip(cond, 'why')`. A test's own title is not a reason. `.todo` is not flagged: it registers a test still owed.                                                        |
| Empty `catch {}` / `.catch(() => {})` with no reason                                                                                           | fail   | Handle it, or throw to `error.tsx`; expected failures use the typed `{ ok:false }` envelope. Never swallow errors in app code. Tooling that must fail open says why: `catch { /* why */ }`, or a comment on the line or above.                             |
| Deleted test file, fewer test cases, fewer `expect()` in a surviving test                                                                      | warn   | Say in the PR where that coverage went (moved? replaced? the code was deleted?), and confirm the behaviour is still asserted.                                                                                                                              |
| "Not implemented" added                                                                                                                        | warn   | Implement it, or say in the PR why it ships unfinished.                                                                                                                                                                                                    |
| The bar itself changed                                                                                                                         | warn   | Tightening is fine and needs no comment. Loosening needs a line in the PR saying why.                                                                                                                                                                      |

**Every warning gets a one-line answer in the PR description.** The script can't tell a good reason
from a bad one ("two words" passes it), and a moved or re-indented old line counts as added, so the
reviewer still reads the diff. Known misses: a call or `catch` split across lines, and a pattern
inside a template literal that spans lines.

## Rules that aren't in the script

- **Never relax a threshold to make a change pass**: the CWV budget, the 44px tap target, a test
  timeout, Playwright `retries`. A flaky test is a bug to fix, per the DoD's E2E rules.
- **Don't cite a gate that isn't wired.** AGENTS.md carries an explicit warning. Before claiming a
  check protects something, confirm it exists in `.github/workflows/`.
- **At least one external opinion.** axe (`apps/web/e2e/a11y.spec.ts`), gitleaks, Squawk and
  `audit:check` are the checks an agent can't talk its way past. Keep them in the loop; don't route
  around them.

## Done when

- [ ] `node .github/scripts/hold-the-bar.mjs` ran against the right base (or CI's `Hold the bar` step is green), and its output was read.
- [ ] Each failure is fixed in the diff, and each warning is answered in the PR description.
- [ ] A loosened bar has a line in the PR saying why.
- [ ] The rules the script can't check were checked by reading the diff.

## Red flags

- A red check went green in the same commit that touched its config. (#247)
- "Pre-existing failure, so I skipped it." Name it in the PR and file it; don't hide it. (hypothesis)
- `--no-verify` anywhere in the session. (hypothesis)
