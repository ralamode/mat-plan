# The e2e browser's time zone comes from the app's default-zone constant

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, `apps/web/playwright.config.ts` pinned the test browser to `'America/Los_Angeles'` as a
    literal, while the app's first paint and the specs' `isoDaysAgo` used `DEFAULT_TIME_ZONE` from
    `apps/web/lib/constants.ts`. Changing the constant alone would have left the browser in the old
    zone, and every date-relative spec would have been off by a day for part of each day.
  - Now the config imports `DEFAULT_TIME_ZONE`, so the browser, the server's default and the specs'
    day arithmetic read one value.
