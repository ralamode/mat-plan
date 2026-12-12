# The sign-up consent step was checked by hand in production and accepted

- **Who it affects:** the maintainer, before the first invited family signs up. Nothing changes in
  the app.
  - Before, the runbook's box for the sign-up consent step (whether it still works while the
    sign-in provider's bot-protection script loads) was owed before the first invite.
  - Now it is ticked with the result of the maintainer's check on 2026-12-11: the checkbox ticks by
    keyboard and by tap with a visible focus ring, no CSP refusals, and sign-up completes. Decision:
    accept. The roadmap's Onboarding & Access row moves on to `OSS-2` §B.
