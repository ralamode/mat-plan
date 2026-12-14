# The program builder's wording is downloaded once for the program pages, measured

- **Who it affects:** people working on the code; nothing changes in the app.
  - A backlog entry said the program builder's wording (about 35 KiB) was split across four groups
    of pages, the day page among them, so moving between them downloaded it again. Re-measured on
    today's code with two identical local builds: the five program pages now share one 36 KiB
    chunk, the day page loads none of it, and only Add athlete carries its own 21 KiB copy.
  - The entry is deleted ([tech-debt.md](../tech-debt.md) keeps the finding in the bundle-size
    note). The obvious clean-up, pointing Add athlete at the shared "Programs" word, was tried and
    makes it worse: the wording then splits into one chunk per program page. The note says so, and
    how to check a later change with a build.
