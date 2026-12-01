# The axe scan prints where the page's title went when it reports a missing title

`expectNoAxeViolations` (`apps/web/e2e/a11y-checks.ts`) now records the page's `<title>`, `<meta>`
and `<link>` changes from the first scan of each document. When axe reports `document-title`, it
prints where each `<title>` sits (`<head>` or `<body>`), what `document.title` reads, and those
changes.

The rare missing-title failure seen once on CI (#830's run) could not be reproduced locally under
eight conditions. The next occurrence's log will name its cause.

The diagnostic asserts nothing and swallows its own errors, so it cannot turn a run red.
`e2e/a11y-title-diagnostics.spec.ts` shows it firing on a planted missing title, while the scan still
fails exactly as before. The tech-debt entry now records what the investigation found, including
that the trace's "370 ms gap" was partly an artifact. It stays open.
