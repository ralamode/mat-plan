### A script checks pull request and issue text before it posts it

A pull request description or comment on this public repository is public the moment it is posted, and
GitHub keeps every version of it. `.github/scripts/gh-post.mjs` takes the same options as `gh`, checks
the exact bytes for terms on the private list and for diagrams GitHub could not draw, and only then
hands them to `gh`. It prints line numbers, never the term or the text, and posts nothing on a machine
with no list. `scan-refs.mjs` gains `--text`, the same term scan on text from stdin, and now fails when
`MAT_PLAN_PII_TERMS` names a file that is not there. The pull request diagram check also fails on a
`fill` with no readable text color. Nothing requires the script yet: the hook that does is the next pull
request. Tooling only: no app behaviour changes.
