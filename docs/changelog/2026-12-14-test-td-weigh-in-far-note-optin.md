# A browser test now fails if the "check the number" question appears for a normal weight

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, the shared browser-test step that logs a weigh-in tapped "Save" on the far-weight
    question ("Check the number: …") whenever it appeared, for every test that logs a weight. That
    kept the one test that can meet the question from stalling, but a question shown by mistake,
    for a weight close to the last one, would have been answered and passed unnoticed.
  - Now `logBodyweight` in `apps/web/e2e/steps.ts` answers the question only when its caller passes
    `{ farNote: 'confirm' }`. Only `log-bodyweight.spec.ts` does: its weigh-in meets the question
    when another test's weigh-in the day before landed first. Every other caller fails, by name, if
    the question shows. (Probed once by hand, not committed: a planted spec that logs a far weight
    without the option fails with that message, and passes with it.)
