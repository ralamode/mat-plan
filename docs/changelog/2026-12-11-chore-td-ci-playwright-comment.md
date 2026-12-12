# A CI comment about Playwright's install check names what to search for, not line numbers

- **Who it affects:** people working on the code. Nothing changes for a person using the app or in
  what CI runs.
- **Why:** the comment above the Chromium install step pointed at line numbers in an older
  Playwright release. They moved in the version installed now, though the behaviour it describes
  is unchanged.
- **What changed:** it names the warning and the cache marker to search Playwright's bundle for,
  and the version it was last checked against.
