# Screenshot captures of today's logged data no longer fail late at night on the East Coast

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** the screenshot tool seeds "today's" rows using the app's default time zone (US
  Pacific), but it ran the browser in the machine's own zone. From midnight to 3 AM on an East
  Coast machine the browser's today was a day ahead of the seeded rows, so captures that wait for
  today's weigh-in timed out.
- **What changed:** the throwaway-database capture now runs the browser in the app's default time
  zone unless `--tz` names another, the same pin the end-to-end tests already use. The capture
  against an already-running server keeps the machine's zone.
