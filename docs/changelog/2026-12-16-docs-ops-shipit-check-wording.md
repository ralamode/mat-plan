# A shipit is posted only after a script has checked its mechanical conditions

- The review skill's shipit step now says to write the shipit to a file first and run the workflow
  board's `board.py pr <n> shipit-check --draft <file>`, posting only on PASS. The script checks, with
  no model: CI green on the head; the PR mergeable, and current with `main` or behind only by
  unrelated commits; a verdict after every review that raised a P0 or P1; a re-check by another
  reviewer after the fix of each one that held; every P2 and rejected finding accounted for; and the
  head named. A failed read holds the PR.
- The shipit gains one line that accounts for the findings that owe a tech-debt row,
  `Tech-debt: filed N · folded N · repeated N`, with each filed row's title on its own line.
- What stays a judgement: whether each fix resolves its finding, and whether the description claims
  only what the diff does.
