# A visitor can no longer switch on Sentry's performance traces

- **What was wrong:** the app is meant to send Sentry errors and no performance traces, with tracing
  set to a rate of 0. Sentry reads a request's own trace headers before that rate, so a request with
  those headers could make the server send a trace too. That would use up the Sentry quota, and
  because Sentry 11 sends traces in a way that skips the app's scrubber, the trace could hold the
  page's address with an athlete's public id.
- **What changes:** the app now answers the sampling question itself, always with no. Errors are
  reported as before. A second setting makes the scrubber run on traces if they are ever turned on;
  it masks ids there, not query strings.
- **How it is held:** a test runs the real Sentry code with both of the app's configurations, records
  what would be sent, and fails if either setting is removed. Nothing leaves the machine.
- **Roadmap:** none moved.
