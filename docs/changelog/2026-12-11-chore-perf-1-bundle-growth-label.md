# A pull request can land bundle growth past the budget by naming each row that grew and why

`PERF-1` (b). Nothing on the screen changes. The 8 KiB tolerance is unchanged.

- **Before:** since the bundle-size check started comparing each PR with its base's build, a PR
  whose own client code grew a route past 8 KiB had no way to land: the old route (re-paste the
  baseline with an attribution line) went with the baseline.
- **Now:** such a PR adds the `bundle-growth-accepted` label and one line per grown row in its body,
  ``Bundle growth `<route>`: <what grew and why>``, then pushes. That row's failure becomes a
  warning quoting the reason. A row with no line still fails, label or not.
- **Safe to print:** the body is read from the event file, never through a workflow expression, and
  the reason is printed only in the accepted row's warning, escaped and cut to 300 characters.
  The label comes from the job's event context, as the skip labels do.
- **Reviewers** read the quoted reasons in the warnings at the head being shipped.

Plan: [perf-1-bundle-growth-label.md](../plans/perf-1-bundle-growth-label.md).
