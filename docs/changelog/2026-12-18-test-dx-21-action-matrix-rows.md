### Every Server Action is now tested to refuse a bad body and to answer a retry the same way (DX-21 PR 1)

The shared boundary-test matrix, which already proved every Server Action refuses a caller with no
session and a caller from another household, now proves the other two tests AGENTS.md makes
mandatory, for every action rather than about half: a malformed request is refused by validation
before anything is read or written, and an action whose request carries a client id answers a
repeat of the same request exactly as it answered the first, with the writer handed the request's
own id. The lists the matrix checks against (which actions are household-addressed, rate-limited
as row writes, replayed, and which writers each module calls) now live in one test file. Test-only:
no app behaviour changes.
