# The security baseline and the runbook agree on when an AI-review action update is checked by hand

Docs only; the app and CI do not change.

- **2026-12-11** — `.github/SECURITY.md` → "CI / Actions secrets" said every `claude-code-action`
  bump is re-verified by hand, with no condition. The runbook's `CLAUDE_CODE_OAUTH_TOKEN` section
  says a bump while the workflow is dormant (no secret set) does not need step 6's re-read, and
  activation does; the workflow's pin comment follows the runbook. The baseline now says the same:
  before merge while active; while dormant, at activation, across every pin since the last one read.
