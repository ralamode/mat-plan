# Beta 1 gate 1 spec — Delta 5: chunk 1's merged migrations, and five launch answers

[Spec → § Delta 5](../specs/beta-1-g1-first-invited-family.md). Docs only; nothing in the app changes.

- **Chunk 1 is 10 PRs, or 11 with the EXCLUDE** (was 11 to 13), from its reviewed plan (#880):
  - the new weekday key and dropping the old one are one migration, (h)–(i), one-way after the
    first add-back;
  - the extension and the EXCLUDE are one migration, (l)–(m), because an EXCLUDE has no NOT VALID step;
  - (f) adds its NOT VALID CHECK before re-running the backfill, in one transaction;
  - (a), (b) and (e) deploy behind a manual Vercel promotion gate, so a build is never served
    before its migration applies; (f), (h)–(i), (j) and (l)–(m) merge in a window with a 2 s lock
    timeout; after (f), an old deployment's write is refused, an accepted exception (maintainer,
    2026-12-01).
- **Corrections:** a reversed weekday range is refused with `23514`, not `22000`; ADR 0010 §5's
  last-write-wins rule does not apply to moves or admissions; the household-delete runbook's
  admissions row moves from (d) to (c). G1a is now about 43 to 55 PRs.
- **Launch answers** (maintainer, 2026-12-01): feedback and consent withdrawal go to the privacy
  notice's "Asking for anything" address; a waitlist entry is removed when its invitation is sent, and
  otherwise every 30 days; one signed consent form per household; setup prefills the household name
  as "Home"; the withdrawn-movement runbook states the gap, with a backlog row after the invite.
