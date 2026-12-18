### CI now fails a Server Action that the shared boundary tests would not reach (DX-21 PR 2)

Every registered Server Action already runs through four shared tests: no session, another
household, a malformed request, and the same request sent twice. An action could still be written
where those tests never look. A new check, `pnpm server-actions:check`, reads every source file and
fails when a file holds an action nobody listed, exports one in a form the tests cannot see, or
imports something that is not pinned in `apps/web/test/server-actions.json`. A new test proves that
each module's own test really calls the shared ones, replaces none of their files with a mock, and
that no helper an action imports opens its own way to the database. The list, the two checks and the files they rest
on join the paths whose changes are the maintainer's to approve. The `verifiers` run that waits for that
approval is not yet a required check. No app behaviour changes.
