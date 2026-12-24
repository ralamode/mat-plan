# The error-reporting tool will not keep a list of recently opened pages in the server's memory

- The next version of Sentry, the error-reporting tool, matches each request against a list of the
  app's pages and remembers up to 1,000 recent page addresses on the server. Those addresses contain
  athletes' public ids. They would never have left the server, but the app has no use for them, so the
  setting is off before that version arrives (#1201).
- Nothing changes in the reports today's version sends. Under the next version, a report about the
  step that runs before each page is named by its method (`middleware GET`) and not also by the page.
- A test runs Sentry's real build configuration and fails if the list comes back. It also fails if the
  file where a browser version of the tool would start is added, because without the list that version
  could put page addresses in the names of its reports.
- The privacy inventory now names the settings that keep Sentry's performance traces off (#1213), says
  what was possible before them, and lists the counts the SDK sends beside error reports.
