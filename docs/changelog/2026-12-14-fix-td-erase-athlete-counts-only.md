# Erasing one athlete: a run against a copy of the database no longer prints the programs digest

- **Who it affects:** the maintainer, when running the "Erase one athlete" procedure. Nothing
  changes for anyone using the app.
  - Before, a dry run against the preview database or a copy of production printed counts only (no
    name, no id ending, no program ids) but still printed the programs digest, and its summary gave
    the row total and that digest by value. With the id ending the operator typed, that was enough
    to run the real erasure without the compare block, where the name and the programs are read
    back, ever printing.
  - Now such a run prints no digest, and its summary gives no `NAME=value` to paste: it names the three
    values and says to take them from a dry run against production. Removing a household's
    programs already worked this way. The row total still prints, as a count, in the summary too.
  - Not closed: for an athlete on no program of their own, the run says `0` and the digest is
    always `none`, so the real erasure can still be confirmed without the compare block. That case
    is tracked on its own.
  - Two new `db:verify` mutations (917, 918) prove the check fails if either comes back.
