# Tech-debt backlog

Known, **accepted** shortcuts and rough edges — deliberate trade-offs we chose to ship, recorded so
they're paid down on purpose rather than rediscovered. This is not a bug list (those get fixed) and
not the feature backlog ([plan.md](./plan.md)); it's the "we know, and here's the plan" ledger.

Each entry: **what & why it's debt → impact → proposed fix → severity**. Newest on top. When you pay
one down, delete it (git keeps the history) and reference this file in the PR.

Related: [lessons.md](./lessons.md) (failures → fixes, so a known trap costs one attempt),
[definition-of-done.md](./definition-of-done.md). Security-specific debt also appears in
[.github/SECURITY.md](../.github/SECURITY.md); cross-link rather than duplicate.

---

## Open

### A migration that drops a foreign key can't pass the check on the code in production (added 2026-12-29, that check's review)

- **What & why it's debt:** the check is red when a foreign key the old code declares is gone
  (`packages/db/scripts/verify/last-deploy.ts`, `finish`), so a renamed key can't hide a changed delete rule. A
  migration that drops one on purpose has no way to say so.
- **Impact:** none today: no planned migration drops a foreign key. The first one that does is blocked until this is built.
- **Proposed fix:** a third kind of entry, `gone`, that names the key and is met only when it is absent.
- **Severity:** low, until such a migration is planned.

### Two CI scripts each add a planted migration to the journal their own way (added 2026-12-29, the review of the check on the code in production)

- **What & why it's debt:** `.github/scripts/last-deploy-run.sh` and `upgrade-selftest.sh` both refuse a dirty checkout,
  write a planted migration with its journal entry, and restore the folder afterwards. Sharing it means editing the older
  script, which the first PR left alone.
- **Impact:** a change to the journal's format has to be made twice; missing one turns `migrate-upgrade` red, not green.
- **Proposed fix:** one sourced helper file for the three steps.
- **Severity:** low.

### No expected streak result has a day that is already final (added 2026-12-30, the review of rows 39 to 43)

- **What & why it's debt:** every row of `packages/shared/src/streak/vectors.json` is today, yesterday or a closed day.
  None has the stage `settled`, and the spec's § Vectors names no such day.
- **Impact:** a `judgeDay` that treats a final day as still open would match every row.
- **Proposed fix:** S1 tests, beside `judgeDay`, that a settled day gets the same outcome as a closed one with the same facts.
- **Severity:** medium, before S1's `judgeDay` merges.

### Nothing checks that two matching versions of one workout carry the same confirmed sets (added 2026-12-29, the vectors' review)

- **What & why it's debt:** two matching versions of a workout on one day are one commitment, and a set logged in
  that workout counts for both (spec Delta 4, item 2). `facts.ts` says so, and row 32 of
  `packages/shared/src/streak/vectors.json` has facts already built that way. The rows start at the facts, so none
  of them can catch code that builds the facts with the sets on one version only.
- **Impact:** a day whose workout is done could read as missed, with every expected result still matched.
- **Proposed fix:** S1 tests it where the day's facts are built: one logged set shows in both occurrences.
- **Severity:** medium, before S1's `judgeDay` merges.

### The check that finds unregistered shared schemas misses three kinds of export (added 2026-12-29, #1346's review)

- **What & why it's debt:** the walk in `packages/shared/src/program/read-shapes.test.ts` keeps only a
  top-level export that is a `z.ZodType`, in a `.ts` file. It does not see a schema inside an exported
  object or array, a `zod/mini` schema, or one in a `.mts` or `.tsx` file. No module has any of these
  today, the test's own registry aside. Nor does it hold the listed exemptions to the `movedBy` and
  reserved-name proofs.
- **Impact:** a shape added in one of those forms would skip the proofs with nothing failing. Invariant
  38 of the [contract's guide](./features/program-contract.md) says what is not seen.
- **Proposed fix:** match `z.core.$ZodType`, descend one level into plain objects and arrays, widen the
  file pattern, and plant one of each in the walk's control.
- **Severity:** low.

### The control-character check exempts a whole input by its name (added 2026-12-29, #1346's review)

- **What & why it's debt:** `HELD` in `packages/shared/src/program/control-chars.test.ts` names
  schemas, not fields, so a second text field added to an input already named there passes untested.
- **Impact:** a new field could take a control character, which Postgres refuses for text (NUL) with an
  error page instead of a message.
- **Proposed fix:** key the list by the field paths the discovery already finds.
- **Severity:** low.

### A weigh-in's note accepts a control character (added 2026-12-29, #1346's review)

- **What & why it's debt:** `freeTextNoteSchema` (`packages/shared/src/text.ts`) refuses a line break
  and no other control character, and `logBodyweightSchema` takes its `notes` through it. Postgres cannot
  store a NUL in text, so the insert would throw rather than refuse. No form sends a weigh-in note, so
  it takes a hand-made request. Not tried against a database.
- **Impact:** an error page for the sender; nothing is stored and no one else is affected.
- **Proposed fix:** refuse `hasControlChar` in `freeTextNoteSchema`, as `shortTextSchema` does, with a
  test per schema built on it.
- **Severity:** low.

### A late repeat of an excusal change cannot have its audit row (added 2026-12-30, the group shapes' review)

- **What & why it's debt:** `streak/shapes.ts` says an older repeat of `changeExcusal` is a new change, so the last to
  arrive wins. The audit's key is the write's `clientId` with the phase, and that id already has its row, so the second
  row is refused and, by GR6, so is the change.
- **Impact:** none yet. Neither the write nor the audit is built.
- **Proposed fix:** know an older repeat by its audit row while that is kept: write nothing, and answer what is stored now
  with `applied: false`. That also stops an old answer replacing a newer one.
- **Severity:** medium, before the slice that audits excusals.

### No sample data shows an extra with a distance unit (added 2026-12-30, the History shapes' review)

- **What & why it's debt:** every extra in `packages/shared/src/history/fixtures.ts` and `progress/fixtures.ts` has
  `unit: null`. The samples have no movement measured by distance.
- **Impact:** none yet. A Last time or History screen built from the samples could drop the unit, show "1 × 2.5" for
  2.5 miles, and still pass its tests.
- **Proposed fix:** add a distance movement to the samples, with one extra of 2.5 `mi`, before the first screen that
  shows an extra's amount.
- **Severity:** low.

### A role change that changed nothing is not remembered (added 2026-12-30, the group shapes' review)

- **What & why it's debt:** `group/shapes.ts` gives a `changeRole` that asks for the role already held no audit row, and
  that row is where a repeat's `clientId` is known from.
- **Impact:** none yet, with no writer. Later: an Admin asks for Member on a Member, another Admin then makes them an
  Admin, and a late copy of the first request makes them a Member again.
- **Proposed fix:** the slice that builds `changeRole` either sends the role the page showed and refuses when it has
  changed, or keeps the id of a change that changed nothing.
- **Severity:** medium, before S7.

### Small helpers written again in each contract module (added 2026-12-30, the group shapes' review)

- **What & why it's debt:** `APPLIED`, the common refusals and the `TRANSPORT_REFUSALS satisfies` line are in
  `group/shapes.ts`, `streak/shapes.ts` and `history/writes.ts`; the owners' refusals are in two of them; `refused` is in
  two fixture files.
- **Impact:** a transport refusal added later is edited in three places. The `satisfies` line catches a missed one.
- **Proposed fix:** one shared module beside `result-of.ts`, with the owners' list in `caller-words.ts`.
- **Severity:** low.

### What a deleted set or note still shows on a day (added 2026-12-30, the History shapes' privacy review)

- **What & why it's debt:** two gaps. (1) A note on a planned item whose own sets were all deleted, while the workout
  keeps another, has no screen on a day over seven days old: three docblocks in `program/day-shapes.ts` say an item with
  no logged row is absent, so nobody could remove the note once the sets are erased. (2) An un-ticked set's numbers stay
  on its row for seven days where a forgotten set can be added, not two, and no spec line decides that.
- **Impact:** none yet. No writer stores a note, and no read sends these.
- **Proposed fix:** before S5 stores a note, list an item with a note and no row, with a fixture. S3b keeps `unticked` to
  `writable` days or the spec states the exception.
- **Severity:** medium, before S5.

### Two reads gate 2's History screens need have no shape yet (added 2026-12-30, the History shapes' review)

- **What & why it's debt:** "Forgot to log something?" lists the last seven days' workouts with sets missing, and
  a cleared day's Restore all says which records did not come back. No read holds the first, and
  `restoreClearResultSchema` only counts. A day's deleted weigh-ins have no shape either: H9 shows them with Put back, and
  needs `canCorrect` on a live one. `canAddForgotten` is also accepted on a `writable` day, which its docblock rules out.
- **Impact:** none until S3b. Each is an added read or an added key.
  `showsOnlyLogged` reads the flag, but its callers in `queries/day/day-plan.ts` and `program/fixtures/build.ts` pass two
  others, so setting it on the plan alone would drop the unlogged workouts.
- **Proposed fix:** H3b adds the first, the check on the flag and the flag to both calls, R5 the second, H9's PR the weigh-ins, each with its own fixture.
- **Severity:** low.

### What the History and Progress shapes leave to the slices that use them (added 2026-12-30, the History shapes' review)

- **What & why it's debt:** `tolerantDayPlanSchema` repairs `slot` and `origin` only, so a later sixth activity or
  a new `deleted` kind would fail an older native client's whole day. The oldest row of a weigh-in range has no
  reading before it for "From the one before". `program/` reads `ACTIVITIES` from `history/words`, the one import that
  way round. The restore's answers have no maximum, and one workout card may be sent twice. `progress/shapes.ts` is tested from
  `history/shapes.test.ts`. Correcting an unplanned set or an activity answers no stored values, unlike
  `rowResultSchema`.
- **Impact:** none yet. No native client exists and nothing sends these.
- **Proposed fix:** S4 adds the earlier reading (within a day `movementHistory` orders by workout, as S4's plan and the cursor do, and the spec's "Order within
  a day" line still says creation time: the spec's next Delta exempts it); S3b moves the activity words to their own
  file and splits the test; the tolerant reader drops a member it does not know before the first native client.
- **Severity:** low.

### What the 30-day rule leaves to the PRs that use it (added 2026-12-30, the 30-day rule's review)

- **Restore all has no answer for a clear past its 30 days.** `restoreClearedDay` (`lib/dal/entries.ts`) counts `ok`
  and `slot_taken` and nothing else, and `restoreClear` answers `notFound` when the clear's records are gone. Out of
  reach while the action serves today and yesterday. **Owner:** S3's R5, which opens older days: answer `expired`
  there, and make the count cover every reason.
- **The last day a record can be put back has no helper.** `restoreUntil` needs it as a date. **Owner:** the first
  screen that shows it (H9): add it to `packages/shared/src/records-kept.ts`, with a column in its cases.
- **A restore that waits on a lock past the end can answer `changed` or `slot_taken` instead of `expired`,** because the
  locked read can take its clock before it waits. Nothing comes back late. **Owner:** R3a, which takes the athlete's
  lock first.
- **Severity:** low.

### A record on another group's prescription takes its place from it (added 2026-12-30, S4 PR 3's review)

- **What & why it's debt:** `movementHistory` (`packages/db/src/queries/progress/`) joins a record's prescription
  by id alone. If an entry names another group's prescription, a fault the runbook's pre-flight (g) looks for,
  that prescription's public id places the record in its day and can be the cursor's `itemKey`.
- **Impact:** an opaque id of another group's, with no name or value. No writer makes such an entry.
- **Proposed fix:** join it through its block with `athleteTemplateBlockIn`, else use the movement's id, with a
  proof and a patch.
- **Severity:** low.

### Three leftovers in the Progress reads (added 2026-12-30, S4 PR 3's review; narrowed by PR 7)

- **What & why it's debt:** `movementHistory` treats an entry in a hidden session as in no workout, with no proof
  and no patch; no writer hides a session. `isShownWeighIn`'s "done" has a proof and no patch; no writer
  stores another. The weigh-in rule is written twice (`last-bodyweight.ts`,
  `isShownWeighIn` in `progress/logged-records.ts`).
- **Impact:** none today. A later edit could drop the first unseen, or change one copy of the rule.
- **Proposed fix:** a proof and a patch for the first, a patch for the second; `last-bodyweight.ts`
  calls `isShownWeighIn` (patch 61 is cut again).
- **Severity:** low.

### The streak's lists have no page size, and today carries no date (added 2026-12-29, the streak shapes' review)

- **What & why it's debt:** `excusalsOf.excusals` has no limit or cursor, which ADR 0010 §1 asks of a list.
  `streakFor`'s `today` and `yesterday` do not say which day they mean, and no read gives the
  group's zone by name without an athlete.
- **Impact:** none on the web in S1. A cached read, or an athlete with their own zone (S2), could be misread.
- **Proposed fix:** three additive keys, each added by the first slice that needs it.
- **Severity:** low.

### Streak word and fixture guards are lists kept by hand (added 2026-12-29, the streak shapes' review)

- **What & why it's debt:** `streak/words.ts` and `caller-words.ts` are zod-free by convention: the guard in
  `apps/web/test/client-routes-are-zod-free.test.ts` checks them only once a guarded route imports them. The
  sign-in id scan in `streak/shapes.test.ts` reads the fixture modules it names. The proof of
  `OWNER_ACTIONS` sits in the streak's test, and `DAY_FINAL` in `hide.ts`, though other groups use both.
  The fixture-id walk in `fixtures.test.ts` does not read `streak/fixtures`, so its excusal rule has no id to
  check yet; and the root-barrel check lets through a schema that a module already in the barrel also exports.
- **Impact:** a later group's fixtures could go unscanned, or zod could enter a words module, with no test failing.
- **Proposed fix:** name the two words modules in the guard, find fixture modules by walking the
  folder, and move the two shared pieces beside `result-of.ts` when the next group needs them.
- **Severity:** low.

### The form of a time zone's name is written in two places (added 2026-12-29, the streak shapes' review)

- **What & why it's debt:** `zoneNameSchema` (`packages/shared/src/streak/shapes.ts`) and `isIanaTimeZone`
  (`packages/shared/src/local-day.ts`) each say which names are taken. They agree today.
- **Impact:** a change to one could let a zone through that the other refuses.
- **Proposed fix:** the rule is in `packages/shared` since S1's first PR, so the schema can read its form from there.
  Its comment still names the rule's old home, `apps/web/lib/date.ts`, which re-exports it.
- **Severity:** low.

### The archive action spells `not_owner` itself (added 2026-12-29, the streak shapes' review)

- **What & why it's debt:** `apps/web/app/p/profile-actions.ts` compares with the literal, while the DAL answers
  with `NOT_OWNER` (`packages/shared/src/caller-words.ts`). The module's imports are pinned in
  `apps/web/test/server-actions.json`, so importing the word there is a change the maintainer releases.
- **Impact:** none today: the union types the literal, so a renamed word fails the typecheck.
- **Proposed fix:** import the word, and pin it, the next time that action's imports change.
- **Severity:** low.

### A day's facts allow two picked versions of one workout (added 2026-12-29, the streak shapes' review)

- **What & why it's debt:** `dayFactsSchema` (`packages/shared/src/streak/facts.ts`) takes two versions both
  marked `picked`, or one picked with no other version beside it.
- **Impact:** a wrong builder would not be caught by the shape; the vectors judge only legal days.
- **Proposed fix:** one refinement, with S1's builder.
- **Severity:** low.

### A program can ask the athlete to note something, and the day page has nowhere to write it (added 2026-12-23, seen on a phone)

- **What & why it's debt:** an item's instructions are free text, so a program can say "floor or
  feet-elevated (your level; note it)". The day page shows that text
  (`components/day/row-parts.tsx`) and has no note field.
- **Impact:** the athlete is asked for something the app cannot take, and which version they did is
  not recorded.
- **Proposed fix:** the item note in
  [three to five groups](./specs/beta-1-g2-three-to-five-groups.md), slice S5 ("Last time and
  note"; D14, LT5 to LT7), after its privacy review and the notice. That spec gives the note its own
  table; the older `V1-9a` row in [plan.md](./plan.md) reuses `entries.notes`, which sits on one set
  and would go when that set is un-ticked, so S5 settles `V1-9a` too. Until S5 ships, write
  instructions that do not ask for a note.
- **Severity:** low (nothing logged is lost or wrong).

### `create-household`'s Applied row says `pending` after it has run (added 2026-12-23, the by-hand group setup's review)

- **What & why it's debt:** the corrections register's Applied column (`packages/db/scripts/corrections/README.md`,
  § Applied) is a date, `pending`, or `standing — never dated`, and is "the only record". The
  `create-household-2026-11-17` row still says `pending`, though the fresh start ran it, and the
  by-hand group setup (runbooks.md) now runs it on request. A date there would publish the day one
  family's group was made, so the runbook leaves the row alone.
- **Impact:** the register claims a correction that has run has not.
- **Proposed fix:** make the row `standing — never dated`, as the erasure rows are, and add "and no
  date" to the paragraph under the table that says it records neither target nor count.
- **Severity:** low (a stale record; no wrong write).

### Keeping an adult's 13+ statement after they leave is not weighed against "another adult can delete their own data" (added 2026-12-17, the 13+ statement plan's re-check)

- **What & why it's debt:** D4 keeps the statement on a removed adult's hidden membership until the
  household is erased. `DEL-1` (`docs/plan.md`) decided "Another adult can delete their own data";
  the statement is that adult's own, and the plan neither sets the two against each other nor
  records it for the future removal writer.
- **Impact:** an adult who leaves has no request that removes their statement.
- **Proposed fix:** decided _(maintainer, 2026-12-29)_: the hidden membership, statement included, is
  erased when that adult asks. Built in [`MEMBER-1`](./plans/member-1-remove-an-adult.md) PR 5, which
  closes this row.
- **Severity:** low (no writer exists yet).

### The create-household correction's refusal does not say what it reads to know the tick has shipped (added 2026-12-17, the 13+ statement plan's re-check)

- **What & why it's debt:** D3, decided 2026-12-17 as recommended, has `create-household` refuse
  once the setup tick ships (its own PR, 13+ PR 5b), but the plan does not say what the correction reads to know
  that (for example, that a create admission has been used). The plan's text of the rejected
  alternative also named only the notice, not spec § Delta 10 item 4 or `SECURITY.md`; moot now
  that it is rejected.
- **Impact:** PR 5b picks the trigger without a recorded reason.
- **Proposed fix:** PR 5b names the trigger in its plan and tests the refusal on it.
- **Severity:** low.

### Which sign-in account is an adult athlete's rests on one owner's word (added 2026-12-17, #1123's review)

- **What & why it's debt:** `docs/runbooks.md` → "Erase one athlete", Precondition 1: nothing in the
  database links a profile to a person, so for both arms an owner says which `here: live` account is
  the adult's. On an adult's own request nothing else checks it, and no owner can object. The
  runbook's ⚠️ states the weakness, accepted by the maintainer (2026-12-17, #1123 round 1).
  ⚠️ **Weaker still for a full copy asked for outside a deletion** (#1134's round-4 re-check, T1):
  "Delete a household" step 1's "Whose copy goes where" covers every full copy, but the adult-profile
  read and the owner's two questions run only inside a deletion, so a stand-alone request has no
  written step asking an owner which profile is the asker's, nor which adults to leave out of an
  owner's copy. Until it does, run Precondition 1's read and questions first.
- **Impact:** an owner who names the wrong account sends the adult's confirmation, and their full
  copy, to another member of the household; on a stand-alone copy, the asker's word alone would.
- **Proposed fix:** `ID-1` links a profile to the account that is that person; the precondition then
  reads the link instead of asking.
- **Severity:** medium (another household member, never outside the household).

### A request stopped for the maintainer has no time bound and no stated outcomes (added 2026-12-17, #1123's review)

- **What & why it's debt:** `docs/runbooks.md` → "Erase one athlete" Precondition 1 and the ledger's
  retention lines stop a request about an adult with no sign-in account, or one not `here: live` in
  the household, for the maintainer to decide case by case. Since 2026-12-18 "Delete a household"
  does the same for a whole household when someone who must be told cannot be, or it is not clear who
  must be. Nothing says how long it may wait or
  what the decision can be, so its ledger entry and the requester's address are kept with no date
  limit, and the requester is told nothing about the wait.
- **Proposed fix:** name the outcomes (erase under a stated check, or cancel and delete the entry
  and its mail) and a time bound after which an undecided request lapses and the requester is told.
- **Severity:** low (rare; nothing is erased while it waits; recorded as a row by the 2026-12-17
  round-1 decision).

### A deletion request whose owner never answers our questions has no lapse (added 2026-12-18, #1134's review)

- **What & why it's debt:** `docs/runbooks.md` → "Delete a household" Precondition 1 asks the owner
  who asked whose each adult profile is and who has turned 18, before any date is set. The 7-day
  lapse covers only the re-confirmation just before the apply, so with no answer here the ledger
  entry and the owner's address are kept under no written rule.
- **Proposed fix:** extend the lapse to these questions: unanswered 7 days after they were sent, the
  request lapses and the owner is told. Decide it with the row above.
- **Severity:** low (nothing is erased while it waits).

### A reply that confirms a deletion is not checked for a forged sender (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** Delete a household → Precondition 1 accepts "a reply to that message
  from that address" and never says to check the reply's authentication. A sign-in address can be
  on a domain with weak or no DMARC, so someone who started the request could forge the reply
  without reading the owner's mailbox. Found by the security lens on the 13+ notice PR; the rule
  came in with #1118.
- **Impact:** low. The real owner still gets the request, the date, the last check and the lapse
  message, and the other owners are told on day 0, so a forgery has to go unnoticed several times.
- **Proposed fix:** a reply counts only if the mailbox's "Show original" shows DKIM or DMARC pass
  for the address's domain, on the maintainer's thread; the same for the last check and a restore.
- **Severity:** low (by hand, several warnings in the way).

### A deletion's day-0 messages go sooner than the notice says (added 2026-12-18, #1134's review)

- **What & why it's debt:** `docs/runbooks.md` → "Leaving" step 1 deletes a household's other mail on
  the apply day and keeps only the confirmation thread until the restore point is deleted. The day-0
  messages to the other owners and adult athletes are threads of their own, so they go on the apply
  day, while the notice's retention table says the emails about a deletion are kept until the restore
  point is deleted.
- **Proposed fix:** decide which is meant, then say in "Leaving" step 1 and the notice's row which
  threads go on which day.
- **Severity:** low (it errs towards deleting sooner, and nothing reads them after the apply).

### An athlete's 13–17 or 18-or-older choice cannot change when they turn 18 (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** the notice now reads `profiles.kind` as an age band, but the app
  cannot change it once an athlete is added (`apps/web/lib/constants.ts`). An athlete added at 17
  stays "13–17", so they cannot ask for their own erasure and their copy goes only to an owner.
  When an owner asks to delete the whole household, the runbook asks that owner who has turned 18, so
  telling such an athlete rests on the owner's answer; "Erase one athlete" reads the stored choice
  only and does not ask.
- **Impact:** a real adult is treated as a minor until someone changes the row by hand.
- **Proposed fix:** decide with 13+ PR 4 or `ID-1` how the band changes (an edit, or a correction),
  and say in the notice how to ask.
- **Severity:** medium (an adult's own rights).

### The notice does not describe the consent tick Clerk's sign-up shows (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** production sign-up shows a Clerk consent tick (#1043). What Clerk
  records of it is in neither the notice's Clerk row nor the inventory's §7, and the AUTH-1
  checklist's box for it is still open. An invited adult will tick two boxes; the guide names one.
- **Proposed fix:** read what Clerk stores in its dashboard, then say it in the Clerk rows.
- **Severity:** low (Clerk already holds the account).

### Three of the notice tests' depth probes are not unique, so they cannot fail on the depth they name (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** in `apps/web/lib/privacy/notice-content.test.ts`, "The tiles are a
  convenience, not a lock." is in a `ul` item and an `ol` item; "How long" and "Upstash" occur at
  several depths. The test's own rule is one probe per depth.
- **Proposed fix:** pick a sentence that occurs once, at that depth, and assert it is unique.
- **Severity:** low (test strength).

### Two dated notice sections still say what the form said, with no superseded marker (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** "What changed on 1 November 2026" ("does not store a separate consent
  timestamp") and "7 December 2026" ("as for every child") are left as published, unlike the 10 and
  11 December sections, which now carry a marker.
- **Proposed fix:** a one-line italic marker on each.
- **Severity:** NIT.

### The onboarding copy cites the notice's old "Children" section (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** `apps/web/components/onboarding/onboarding-copy.ts`'s privacy lines
  still say "Child or Adult" and "children included", and a docblock cites "Children", which the
  notice now calls "Athletes aged 13–17". Not live (the preview harness only).
- **Proposed fix:** 13+ PR 4 (screen copy), as the inventory's 2026-12-17 entry lists.
- **Severity:** low.

### The notice does not say the first outside deletion waits on the restore drill (added 2026-12-17, the 13+ notice's review)

- **What & why it's debt:** both erasure runbooks make `OPS-3`'s drill a precondition of the first
  outside family's deletion. The notice says a deletion is done on request after the pause. Held
  as not a defect today: the invite itself waits on the drill.
- **Proposed fix:** if the drill ever trails an invite, the notice says so.
- **Severity:** low.

### The runbook pointer test reads only lower-case, comma-listed step citations (added 2026-12-17)

- **What & why it's debt:** `erasure-gates.test.ts`'s `cited()` finds the step labels an erasure's
  printed pointer names with `/steps? ((?:\d+[a-z]?(?:, | and )?)+)/`, so a capitalised "Step 9"
  or a range ("steps 1–9") in the pointer text is never checked against the runbook. Every pointer
  today is written in the matched shape. Found by the external read on #1118; it predates that PR.
- **Impact:** a later pointer that cites a missing step in one of those shapes passes the test, and
  the operator is sent to a step that does not exist.
- **Proposed fix:** match case-insensitively and expand ranges, or fail on any `step`/`steps` token
  the parser cannot read.
- **Severity:** low (operator text; no data path).

### Each reload of "not linked yet" is one call to Clerk, with no per-person limit (added 2026-12-16)

- **What & why it's debt:** before showing setup, the app asks Clerk for a signed-in adult's verified
  email address when they have no household (`getSetupEligibility`, `apps/web/lib/dal/setup/setup.ts`).
  The read is cached for one page render, and never made for a member, but nothing limits how often
  one person triggers it: each reload of the "not linked yet" page is one Backend API call. Accepted
  at G1, where every such adult was invited by hand (the onboarding plan, item 4).
  Since 2026-12-23 (chunk 2w PR 2w3) the home page `/p` makes this read, so the loop is reachable.
  Since 2026-12-26 that screen has a "Check again" link, which makes the loop easier to hit.
- **Impact:** one person reloading in a loop spends Clerk's API rate limit for everyone. A Clerk
  refusal shows "not linked yet" and reports one fixed tag, so nobody is let in wrongly, but an
  invited adult could be told they are not linked while the limit recovers.
- **Proposed fix:** put the read behind the shared limiter, keyed on the Clerk user id, or cache the
  answer per user for a short time; decide when sign-up widens past hand-invited families.
- **Severity:** low (cost and availability; no data exposure).

### Three copies of a removed timetable remain, and the scan does not cover them yet (added 2026-12-13, #1077)

- **What & why it's debt:** #1077 took a real weekly timetable out of the working tree. The data
  inventory's §9 residual 7 lists the copies it could not remove: git history, an applied
  migration's comment, and an old pull request's description edit history.
  - Deleting the description revisions is a manual step in GitHub's web UI. Only the maintainer can do it.
  - The ref scan finds only terms on the private `OSS-1` term list, and the times aren't on it yet.
- **Impact:** until both are done, the edit history is a readable public copy, and a scan of every
  ref passes without seeing the times.
- **Proposed fix (the maintainer):**
  - Delete the description's earlier revisions.
  - Add each form of the times to the term list: both dashes, with and without a space before "pm",
    "pm" and "p.m.", and the 12-hour and 24-hour forms.
  - Run `pnpm scan:refs` ([runbooks.md](./runbooks.md) → "Scan every ref for personal data").
- **Severity:** P1 (privacy: a minor's routine in a public place).

### Nothing measures code health, so the maintenance work has no queue (added 2026-12-09)

- **What & why it's debt:** the code grows with every feature and nothing counts it: the largest
  product component is about 1,800 lines, a third or more of some library folders is comment
  lines, product comments carry thousands of backlog ids and markers, and the heaviest tests mock
  nine modules. Clean-up work is picked by whoever notices, and no check stops a change making a
  file worse.
- **Impact:** each file a change touches costs more to read than the last time, for people and
  agents alike, and the maintenance work runs out of items while the debt is still there.
- **Proposed fix, three parts:** (1) a read-only report, `pnpm health:report`, that ranks files and
  tests by size, comment share, history markers in comments, duplicated lines, mocks per test and
  tests that read source as text ([plan](./plans/td-code-health-measure.md)); its queue is the
  maintenance work's next item. (2) A ratchet in CI: a changed file may not get worse than its
  recorded baseline on those numbers, with an escape label used with a reason. Its own plan, after
  (1) has run on `main`. (3) Standing capacity for maintenance: a workflow rule, outside the repo.
- **Picking an item from the queue:** take the top row whose files no lane in flight owns
  ([parallel-work.md](./parallel-work.md), gate 1), and say in the PR which measure it moves.
- **Severity:** medium.

### Mermaid in tracked docs is not checked, and the root workspace has no minimum release age (added 2026-12-05, DX-20)

- **What & why it's debt:** DX-20's `pr-mermaid` check parses diagrams in PR descriptions only.
  `docs/architecture.md`, `docs/roadmap.md` and the milestone files hold the repo's diagrams, and
  `architecture.md` carried two that GitHub could not render until 2026-12-01. Separately, the
  root `pnpm-workspace.yaml` has no `minimumReleaseAge`: Dependabot's 7-day cooldown covers its
  PRs, but a hand-run `pnpm add` resolves whatever was published a minute ago. DX-20's own package
  sets 7 days.
- **Impact:** a broken doc diagram is found by eye; a hand-added dependency can lock a release from
  inside the window the cooldown exists for.
- **Proposed fix:** a second step in `.github/workflows/pr-mermaid.yml`, on `docs/**` paths, running
  `check-mermaid.mjs --file` over the changed markdown. `minimumReleaseAge: 10080` in the root
  `pnpm-workspace.yaml`, after checking what Dependabot and `pnpm install --frozen-lockfile` do with it.
- **Also:** a `package.json` or `tsconfig*.json` under `.github/mermaid-check/` still runs the
  mutation proof on `main` (not on its pull request), because any of either is a trigger in
  `changed-scopes.mjs`, though that folder is outside the pnpm workspace. And nothing yet shows that Dependabot's own pnpm honours that folder's `minimumReleaseAge` for
  transitive versions. On its first PR there, compare each new
  lockfile version's publish time (`registry.npmjs.org/<name>` → `.time[<version>]`) with the PR's.
- **Severity:** low.

### The heavy-run lock's crashed-stealer recovery has one untested gap (added 2026-12-04, the race-test fix)

- **What & why it's debt:** `pid-lock.mjs` clears a stale lock only under a steal guard. A guard
  left by a stealer that crashed is moved aside and checked, and is put back if someone retook it
  in between. Its own comment names the residual: a fourth taker that links a guard inside that
  put-back gap. It needs a stealer to crash mid-steal and four takers within microseconds, and the
  guard holder re-checks that the guard is still its own before it clears anything.
  `heavy-slot.test.sh` covers a crashed stealer's guard and three live takers racing, but not that
  gap. One assumption is untested too: a holder is alive only while `ps -o lstart=` reads the
  start time it recorded, so a misread (a wall-clock step on Linux, say) would make a live holder
  look dead. The flaky "three takers racing" failure was most likely the test's fixed hold time, not this
  (lessons.md → CI).
- **Impact:** at worst two heavy runs share the machine once. The lock is best-effort and not a
  security boundary (`pid-lock.mjs` header).
- **Proposed fix:** none planned. Close it only if a double hold is ever observed with every taker
  alive throughout. Taking the guard with `flock` instead of link-and-rename would remove the gap,
  but `flock` has no portable form in Node.
- **Severity:** low.

### The DB proofs run PostgreSQL 18.7, and production's major is not recorded (added 2026-12-04, the PGlite pin)

- **What & why it's debt:** `db:verify`, the mutation proof and the case-table runner all run on
  PGlite, and each PGlite 0.x minor bundles a different PostgreSQL major: 0.5.17 is 18.7, 0.6.0 is
  19.0. #897's weekly group moved the repo to 0.6.0 without anyone choosing PG 19. The catalog now
  holds `~0.5.17` (`pnpm-workspace.yaml`), and `.github/dependabot.yml` ignores PGlite `>=0.6.0`
  and gives its patches their own PR, so a Postgres major is a deliberate change. Three Postgres
  runtimes remain, on two majors: PGlite 18.7, `pnpm e2e:local`'s embedded Postgres 18, and CI's
  `e2e` service `postgres:17`. The preview database measured 18.7
  ([scale-3](./plans/scale-3-statement-timeout.md)); **production's major has not been read.**
- **Impact:** a statement only a newer major accepts passes `db:verify` and fails only where it is
  deployed, or in `e2e`, which is not a required check. A behaviour difference between majors is
  caught by nothing.
- **Proposed fix:** read production's major once, read-only (`SHOW server_version`), and record it
  here and in the PGlite comment in `pnpm-workspace.yaml`. Take PGlite 0.6 when production runs
  PostgreSQL 19 (the catalog range and the Dependabot `ignore` together); move CI's `postgres:17` to production's major in its own PR.
- **Severity:** low.

### Every route's JavaScript can grow by about 1 KiB at once when Turbopack lengthens its module ids (added 2026-12-03, the bundle growth since #862)

- **What & why it's debt:** #879's bundle-drift table
  ([its fragment](./changelog/2026-12-01-perf-td-shared-side-effects-false.md)) charged #865 with
  +0.7 to +3.0 KiB on every route, `/` included, and gave no cause. `next build` and `next analyze`
  at #865 (`adb3417a`) and at its parent (`20c3ebaf`) split it in two. The parent's build totals
  equal #862's CI baseline to the byte.
  - **#865's own code, about 0.6 KiB,** on the routes that loaded the program shapes:
    `value-origins.ts` (336 B, new), `day-shapes.ts` (+233 B), `program/index.ts` (+17 B), zod
    (+49 B net). `/design/program` also loads the fixtures #865 extended (1.7 KiB in all). None of
    it ships on `/`.
  - **The rest, +0.6 to +1.3 KiB on every route, is no code.** The build went from 5,286 modules
    to 5,297, and every Turbopack module id gained a digit (`33201` became `933201`), so every id
    and every reference to one is a byte longer. Hundreds of unchanged modules (Next's router,
    Clerk, the app's own files) grew by 1 to about 50 B each, most by 1 to 5 B. All of `/`'s
    +739 B is this.
  - **On `main` today** (`59cc555f`, after #879's `"sideEffects": false`) the build has 5,021
    modules and the shorter ids again, and `value-origins.ts` (297 B) ships only on
    `/p/[profileId]` and `/design/program`, the two routes whose client code uses `day-shapes.ts`.
  - **Inferred, not documented by Next:** that the id width follows the module count, and that
    the analyzer's module count (every layer, server included) is the count that matters. On that
    reading the build is about 270 modules below the next widening.
- **Impact:** when it happens again, every route grows by about 1 KiB in a PR that did not cause
  it. That is under the bundle gate's 8 KiB tolerance. _(Restated 2026-12-11: it was "but it
  reaches the next baseline refresh as growth with no reason"; the check now compares each PR with
  its base's build, so the jump shows only in the PR that crosses the widening, as its own growth.)_
- **Proposed fix:** none to make. Next has no setting for id length (`turbopackModuleIds` takes
  only `'named'` or `'deterministic'`), so the shortcut accepted is the bytes. To recognise it:
  compare the first module id in any chunk under `.next/static/chunks/` before and after. One digit
  longer, with growth spread thinly over unchanged modules in `next analyze`, is this; anything else
  is real growth.
- **Severity:** low.

### FAM-1's action schemas are still client JavaScript in the root barrel (added 2026-12-01, BETA1-G1 chunk 0 PR 2)

- **What & why it's debt:** fifteen schemas only a Server Action, a fake or a test parses (the four
  row writes and their result, `createProgramSchema`, `renameProgramSchema`, `saveWorkoutSchema`,
  `weekDraftSchema`, `copyDraftSchema`, `newItemSchema`, `assignDraftSchema`, `takeOffSchema`,
  `programOrderSchema`, `workoutDraftSchema`) are exported from `@mat-plan/shared`, which client
  components import, so each is built on every route. Beta 1's write schemas went to the
  `@mat-plan/shared/program/writes` subpath instead
  ([chunk 0 plan § Amendment](./plans/beta1-g1-chunk-0-contract.md#amendment-2026-12-01-where-the-write-schemas-live)),
  where six of them measured 480–612 B per program and day route (the difference between
  #876's two heads, CI runs 46667906236 and 46676049891).
- **Impact:** bytes on every first load; no correctness risk. Some ARE parsed on the client today
  (`editor-draft.ts`, `item-picker.tsx` parse with input schemas), so those keep a client import.
- **Proposed fix:** measure first (`next build --analyze`); move the schemas no client parses to
  `/program/writes` with their types left in the barrel; shrink
  `WRITES_ALREADY_IN_THE_BARREL` in `packages/shared/src/program/read-shapes.test.ts`, which freezes the
  list until then. The same list holds nine older practice, hide and clear schemas (`practice-shapes.ts`,
  `hide.ts`, `clear-day-shapes.ts`), owed the same measurement.
- **Severity:** low.

### `/settings` ships without zod only because the bundler drops unused barrel modules; no guard holds it (added 2026-12-01, shared `sideEffects: false`) — ✅ CLOSED 2026-12-04

> **Closed (upkeep).** `app/settings/athlete-list.tsx` takes `PROFILE_KIND_LABELS` from
> `@mat-plan/shared/values`, and `/settings` (its `layout` and `page`) is now one of
> `client-routes-are-zod-free.test.ts`'s routes and roots. Before the import moved, the guard named
> the barrel import, with one chain per zod module (`page.tsx:5 → athlete-list.tsx:3 →
packages/shared/src/index.ts → … → zod`); after it, the guard is green and nothing else in the
> route's client graph reaches zod. The text below is the original record.

- **What & why it's debt:** with `"sideEffects": false` on `packages/shared`, `/settings` stopped
  loading zod (−158.6 KiB): its one shared value, `PROFILE_KIND_LABELS` in
  `app/settings/athlete-list.tsx`, comes from the barrel but lives in a zod-free module, and the
  bundler now drops the barrel's other modules. `apps/web/test/client-routes-are-zod-free.test.ts`
  walks static imports, does not model that pruning, and does not list `/settings`, so one barrel
  import of a value from a zod module puts the 156 KiB back. The bundle gate would catch it, but as a
  failing row (to re-baseline, until 2026-12-11; since then, growth against `main`), not a named
  import chain.
- **Proposed fix:** point `athlete-list.tsx` at `@mat-plan/shared/values`, add `/settings` to the
  guard's routes and roots, and fix whatever else in its client graph the guard then names.
- **Severity:** low. The bundle gate still fails a regression of that size.
- **Context:** found while measuring the `sideEffects` change
  ([its fragment](./changelog/2026-12-01-perf-td-shared-side-effects-false.md)).

### Modules under a `loading.tsx` are copied into a second first-load chunk (added 2026-11-30, bundle-drift attribution)

- **What & why it's debt:** Turbopack gives each `loading.tsx`'s client references their own merged
  chunk (the default `minChunkSize`, 50 KB), so a module a route's page and its loading file both reach
  is shipped twice in that route's first load. Measured with `next build --analyze` at #857's merge:
  the rail tree (#851, #857) is copied twice on `/p`, `/p/new`, `/p/[profileId]` (+ `/edit`,
  `/routine`) and `/programs*`, as are the footer and link code that were already there (31.8 KB on
  `/edit` before #851, 36.6 KB after #857).
- **The option, for a maintainer call:** `experimental.turbopackChunking.minChunkSize` in
  `next.config.ts`. At 5000 it measured −33.5 KB on shell routes and −7 KB on `/`, but `/edit` went
  from 18 chunks to 28. At 20000 it measured −12.7 KB on shell routes, +0.3–0.5 KB elsewhere, and 3
  more chunks. It is experimental and trades bytes for requests, so it wants a field measurement (LCP
  and INP on a phone) before it is set.
- **Severity:** low. Bytes already cached after the first visit; no correctness risk.
- **Context:** found by the bundle-drift attribution in
  [the zod-free client plan](./plans/td-bundle-zod-free-client.md).

### The "current" marker disappears under forced colours (added 2026-12-01, from the forced-colours focus review)

- **What & why it's debt:** forced colours repaint fills to `Canvas` and every border to one colour.
  - **The athlete switcher's current pill** (`components/day/athlete-switcher.tsx`): `bg-primary
border-primary`, and every pill is `font-medium`, so the current athlete cannot be told apart.
  - **The week strip's viewed day** (`app/p/[profileId]/day-nav.tsx`): only `font-medium` is left.
  - **The nav rail's current row** (`components/layout/nav-rail.tsx`): its `border-foreground` looks
    like every other border; only `font-medium` is left.
  - **The theme toggle's selected option** (`components/theme/theme-toggle.tsx`, on Home): it is
    shown by its `bg-foreground` fill, so only `font-semibold` is left (added 2026-12-04, from the
    profile-tile edge fix's UX lens).
- **Impact:** low. Forced colours exist only on Windows (a laptop or tablet), and the page's `<h1>`
  and date line still name the athlete and the day. The theme toggle has no such backup (the chosen
  theme shows only as bold text), but under forced colours the system replaces the theme's colours
  anyway, so the choice changes little there.
- **Proposed fix:** `forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]` on the four
  current markers. It stays distinct from the `Highlight` focus outline by that outline's 2px gap.
- **Severity:** low.

### Profile tiles have no edge under forced colours (added 2026-12-01, from the forced-colours focus review) — ✅ CLOSED 2026-12-04

> **Closed (upkeep).** Each athlete tile on Home and its avatar circle get `forced-colors:border`
> (`components/profiles/profile-tile.tsx`): a 1px edge, a card's weight, lighter than a band's 2px or
> the logged tick's 4px. The avatar was in the same state, its `bg-primary` fill dropped, leaving a
> bare initial. `e2e/forced-colors-focus.spec.ts` reads both edges' width: 1px under forced colours
> (0px without the fix), and 0px outside them. The text below is the original record.

- **What & why it's debt:** `components/profiles/profile-tile.tsx` draws the tile's boundary with
  `ring-1`, a box-shadow, which forced colours drop, so on `/p` each tile is bare text.
- **Impact:** low; the tiles still read as a list of names and links.
- **Proposed fix:** `forced-colors:border` on the tile.
- **Severity:** low.

### No focus indicator under forced colours, app-wide (added 2026-11-30, the day-section bands plan's UX lens) — ✅ CLOSED 2026-12-01

> **Closed (lane S).** Measured first: under `forcedColors: 'active'`, 153 of 236 focus stops on
> `/p`, the day page, `/programs` and `/settings` (390 and 1280px) had no outline. One unlayered rule
> in `globals.css` now gives every `:focus-visible` a 3px `Highlight` outline under forced colours,
> and the label of an `sr-only` input (the theme toggle) the same, offset by `--forced-focus-offset`
> (rows that clip it set `-3px`). `e2e/forced-colors-focus.spec.ts`
> pins both halves: an outline under forced colours, and none outside them. The per-class fix
> proposed below was superseded: `focus-visible:ring-*` is hand-typed at 23 sites. The text below is
> the original record.

- **What & why it's debt:** the app draws focus as a box-shadow ring on an `outline-none` element:
  `FOCUS_TARGET_CLASS` (`focus-visible:ring-3`, `lib/constants.ts`), used for the focus targets of
  the day page, the athlete switcher and the program builder, and the `Button` base
  (`focus-visible:ring-3 focus-visible:ring-ring`, `components/ui/button.tsx`). Forced-colours
  mode (Windows High Contrast) drops box-shadows, and it repaints every border in the same system
  colour, so the Button's `focus-visible:border-ring` changes nothing either. A keyboard user in
  forced colours sees no focus on those controls. The ✓ is the exception: `TICK_FOCUS_CLASS` draws
  a real outline.
- **Impact:** low to medium. Few users of a family logger on phones run forced colours, but for
  those who do, keyboard use is guesswork. axe does not check it, and no e2e emulates forced
  colours on focus.
- **Proposed fix:** add `forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-3`
  to `FOCUS_TARGET_CLASS` and the Button base, and an e2e that focuses one of each under
  `emulateMedia({ forcedColors: 'active' })` and reads the computed outline. Check the
  `focus-ring.test.ts` translucency scan still passes.
- **Severity:** low. Found while planning the day-section bands
  ([plan](./plans/td-day-section-bands.md) → Out of scope).

### Keyboard focus after a switch from the day page's athlete switcher falls to the page body (added 2026-11-30) — ✅ CLOSED 2026-12-11

> **Closed (tech-debt-3), for keyboard focus.** The rail's focus flag in
> `components/layout/nav-rail-memory.tsx` now records which nav focus was in (`lastNavFocus`: the
> rail or the switcher row), and the fallback's row and the landed page's both restore focus to
> that nav's `aria-current` pill. The row's restore may scroll the page (it sits in the page's
> flow; at 200% text a wrapped pill can land below a short screen's fold); the rail's keeps
> `preventScroll`. Unit tests in `nav-rail-memory.test.tsx`; the browser check is
> `e2e/a11y.spec.ts`'s held switch at 390px, which also asserts the ring shows (`:focus-visible`).
> **Not closed:** a switch made with a touch screen reader, or with iOS Switch Control or Android
> Switch Access in tap mode (next entry). "Switch access" in the original record below means a
> keyboard-driven switch only. A Tab to another pill while the page
> loads was restored to the opened pill until 2026-12-27; it now stays on the pill tabbed to. The text below is the original record.

- **What & why it's debt:** Enter on an athlete in the day page's switcher row (below `lg`) removes
  the focused link with the page, and Next (16.5.0) leaves focus on `<body>`. #851 restores focus
  after a switch, but only for the nav rail: its flag is set by focus inside the `<nav>` named
  `NAV_RAIL_COPY.label` (`components/layout/nav-rail-memory.tsx`). The switcher row is now drawn from
  the same memory during the switch (`RememberedSwitcher` in `nav-rail-memory.tsx`), so there is a marked
  link to restore to; nothing restores to it.
- **Impact:** low. A keyboard user on a phone or tablet (a hardware keyboard, or switch access)
  starts again from the top of the page after a switch, as before #851. One who presses Tab while
  the loading state is up lands on the remembered row's first pill, and loses that focus to `<body>`
  too when the page lands and replaces the row. A screen-reader user loses the landing cue too: a
  slow switch says "Loading…" (`components/layout/loading-announcer.tsx`), but the day page's title
  never names the athlete, so between two athletes on one day nothing says the page has arrived. The
  focus restored to the `aria-current` pill ("Athlete 2, current page") would be that cue.
- **Proposed fix:** track focus in the switcher's `<nav>` (found by `ATHLETE_SWITCHER_LABEL`) as the
  rail's is tracked, and restore to its `aria-current` pill when the remembered or landed row mounts.
- **Severity:** low.

### A switch made with a touch screen reader or switch control may land with no cue that the page has arrived (added 2026-12-11)

- **What & why it's debt:** after a switch between two athletes on the same day, the landing cue is
  focus on the opened athlete's pill ("Athlete Two, current page"): the day page's title never
  names the athlete, so Next's route announcer says nothing, and a slow switch's "Loading…"
  (`components/layout/loading-announcer.tsx`) is the last thing heard. The rail and the switcher
  row restore that focus only after a KEYBOARD switch: every `pointerdown` clears the flag
  (`nav-rail-memory.tsx`), and on a phone a VoiceOver or TalkBack double-tap, or a Switch Control
  or Switch Access "Tap", is delivered as a touch. Whether any of them moves DOM focus to the
  link, or skips `pointerdown`, has not been checked on a device.
- **Impact:** low, unmeasured. A screen-reader or switch-control user switching athletes on a
  phone may hear or see no sign that the new athlete's day has arrived.
- **Proposed fix:** first a device check. On the preview URL, with the network throttled to Slow
  3G (Safari Web Inspector for iOS, Chrome remote DevTools for Android), activate another
  athlete's pill in the day page's row with each of iOS VoiceOver, Android TalkBack, iOS Switch
  Control (Tap) and Android Switch Access. Pass: the reader says "<name>, current page" on
  landing without a swipe (for switch control, the opened pill has the focus ring). Record the
  result in the Tech-Debt row. If no cue,
  weigh a polite "<name>'s day" announcement on landing, gated to a switch between athletes so it
  does not double Next's announcer on a route whose title changes.
- **Severity:** low.

### A row's Reload is named only "Reload", and the failure sentence never mentions it (added 2026-12-01, the recast-announcement fix's UX lens)

- **What & why it's debt:** every row's Reload button (`components/day/row-parts.tsx`) is named
  `DAY_COPY.reload` alone, so a screen reader's list of buttons shows several identical "Reload"s
  with no row named. And the sentence a refusal says (`DAY_COPY.announce.failed`) names the row and
  the message but not the button, so a VoiceOver user hears "Couldn't confirm this saved." and must
  swipe through the row to find the one way to recover.
- **Impact:** low. The button sits directly under the message it belongs to; a sighted person sees
  which row it is.
- **Proposed fix, to weigh:** name the button for its row (`aria-describedby` the row's message, or
  "Reload, <row>"), and an announce-only suffix when the refusal offers Reload ("… Reload to
  check."). Both change copy every refusal says, so they want a UX read of their own.
- **Severity:** low.

### A screen reader can hear "Couldn't save. Try again." for a tap the row then recasts as unconfirmed (added 2026-11-30, PERF-3 PR 3 review) — ✅ CLOSED 2026-12-01

> **Closed (Tech Debt lane).** `fail` no longer announces in the refusal's own render: it hands its
> sentence to the row's quiet-row effect (`toSay`), which already waits for a kept tap. A tap that
> lands on the answer is recast first, so the row says one sentence: "Couldn't confirm this saved."
> for a `retry` or `own_hidden`, the refusal's own words otherwise. The UX lens chose this over
> announcing the recast after the fact, which a screen reader would read as a second sentence after
> the wrong one. `kept-tap.test.tsx` pins it: four cases fail on the old code, the matrix's two
> `answered` + `retry` cells (✓ and un-✓), the P1-1 probe, and the P2-1 case added in review (a
> refused ✓ with a tap held, then a tap on its answer). The comment on the recast's identity check now says no path reaches
> it with another message. The text below is the original record.

- **What & why it's debt:** a tap that lands after a refused ✓'s answer but before its render is
  recast by `send` (`use-row.ts`) as a dropped tap's refusal: no "not saved", Reload, and
  "Couldn't confirm this saved." on `retry` (#845, invariant 22). The row's message is recast, but
  `fail`'s `showError` has already announced the plain "Couldn't save. Try again." in that same
  window, and the recast adds no sentence, so a screen-reader user hears "try again", which
  invariant 22 says a dropped tap's refusal never says.
- **Impact:** low. The window is under a frame, and nothing is written; a sighted person sees the
  right message.
- **Proposed fix, to weigh:** announce the recast message once through the day's announcer when
  `send` recasts, or write the exception into invariant 22. In the same PR, say in the comment on
  the recast's identity check (`error === last.shown`) that no path reaches it with a different
  message today (review NIT).
- **Severity:** low. Owner: Tech Debt lane.

### A Change saved from the ✕ press watch's timer may send twice if a ✓ lands before its render (added 2026-11-30, PERF-3 PR 3's audit) — ✅ CLOSED 2026-12-12

> **Closed (Tech Debt lane).** Reproduced first: in `change.test.tsx`, the watch's timer and a ✓
> in one `act` (so React renders after both) sent two amends. `use-change.ts` now keeps its own
> write in flight in a ref (`amendInFlight`), set and cleared around `r.amend` by `sendAmend`, and
> `commit` reads it beside `r.pending`. The watch and the ✓ both reach the write through `commit`,
> so one check covers both, as `keptNow` does for the kept tap. The probe fails on the old code and
> passes now. `undo` takes the same check as a backstop (a click renders before the next click, so
> real input cannot reach it twice); its test pins the guard. The entry is kept below as the record.

- **What & why it's debt:** `noteCancel` in `use-change.ts` calls off a press that began on ✕ after
  `CANCEL_CLICK_GRACE_MS` (`callOff`), and sends the typed Change if focus has left the row. Its
  guard reads `latest.current.pending`, which is refreshed by a render. If the row's ✓ is pressed
  after `callOff` has sent the Change but before the row re-renders, nothing in that window says a
  Change is saving, so a second amend can go out. Found by reading during #845's last-tap audit;
  it predates #845 and was not reproduced.
- **Impact:** low. Both amends carry the same typed numbers, so a second one would store the same
  value; the cost is a duplicate request and a possible stale refusal.
- **Proposed fix, to weigh:** first a probe (a held `amendRow`, the ✕ press watch fired, then a ✓
  before the re-render; count the amends). If it reproduces, keep the Change's in-flight state in a
  ref read by both `callOff` and `press`, as #845 did for the kept tap (`keptNow`).
- **Severity:** low. Owner: Tech Debt lane.

### Ten Server Actions resolve the household two to four times per call (added 2026-11-30, PERF-3 2a)

- **What & why it's debt:** React's `cache()` does not share inside a Server Action
  (`docs/lessons.md` → Next.js 16), so each DAL call that resolves the scope pays for Clerk's
  `auth()` and the membership lookup again. Counted from the source on 2026-11-30, beyond
  `enterMutation`'s own `auth()`: two resolves in `logBodyweightAction`, `logLifeActivitiesAction`,
  `editRoutineAction`, `clearDayAction`, `restoreClearAction` and `renameAthleteAction`
  (`getProfileByPublicId`, then the write); three in `editBodyweightAction` and `editPracticeAction`
  (the profile, the row's day, the write; four on the stale-value path) and in
  `archiveAthleteAction` and `restoreAthleteAction` (the action's `getProfileByPublicId`, the DAL's
  again, then the DAL's own scope, which archive narrows to the owner). The household-addressed actions (the program builder's eight, Add
  athlete, Program order) and, since PERF-3 2a, the four row writes resolve once. The plan's panel
  estimated "12 other actions"; the count is ten.
- **Impact:** low; each resolve is one `auth()` and one 2-row query, about 5 ms locally, more on a
  cold connection. Correct either way: every resolve answers the same.
- **Proposed fix, to weigh:** the row writes' shape (the one DAL call resolves the scope and checks
  the athlete in it, `lib/dal/day/row-scope.ts`) action by action, or one request-scoped memo of the
  principal and the scope. Not the memo without a plan: it is a cache keyed on a person, and AGENTS.md
  forbids caching per-user data across requests. 🔴 A helper of that shape RETURNS a scope, so it is
  a household resolver: it joins `packages/db/src/scope.test.ts` → `SCOPE_RESOLVERS` in its own PR.
  That list is what guard 5 checks (no file outside `lib/dal` may name a listed resolver) and what
  `lib/dal/scoped.test.ts` reads as a resolved scope; an unlisted resolver is seen by neither.
- **Plan:** [td-action-scope-once.md](./plans/td-action-scope-once.md) (v1 in review, 2026-12-12):
  the row writes' shape for all ten, in four PRs, through one new resolver that also returns the
  athlete's archived flag; the per-request memo is weighed there and rejected.
- **Severity:** low.

### The page's `<title>` briefly disappears after a Server Action's re-render (added 2026-11-26, from #830's e2e retry)

- **What & why it's debt:** after a save, the page can have no title for about 300 ms. It is a race,
  so it is intermittent, and it is **Next's, with React's timing, not our code** (cause found
  2026-12-24). When the e2e axe scan lands in the gap it fails on `document-title`. Seen on CI in run
  45895755653 (`log-bodyweight.spec.ts`, whose scan now waits for the title first) and run
  51652497728 (`clear-day.spec.ts`).
- **The cause** (Next 16.5.2):
  1. Next gives the page's metadata a new React key on every response (`getFlightMetadataKey` in
     `dist/server/app-render/app-render.js`: the request's id plus `m`). So every re-render unmounts
     the old `<title>`, `<meta>` and `<link>` tags and mounts a new set.
  2. The new set sits in a Suspense boundary with no fallback (`dist/lib/metadata/metadata.js`). If
     it isn't ready when React commits, nothing takes its place.
  3. React shows a late boundary no sooner than 300 ms after the last fallback, so the gap lasts
     about 300 ms.
- **The evidence:** a bare Next app with none of our code, counting re-renders that lost the title:

  | Bare app                                                            | Title lost |
  | ------------------------------------------------------------------- | ---------- |
  | Next 16.5.2                                                         | 10 of 400  |
  | Next 16.5.2, patched to a constant key                              | 0 of 400   |
  | Next 16.5.2, `htmlLimitedBots: /.*/` (the metadata is not streamed) | 0 of 400   |
  | Next 16.6.0-canary.34 (the newest on 2026-12-24)                    | 18 of 640  |

  In this app, one run each: the command below failed 2 of 21 tests on stock Next, both on
  `document-title`, and none of 21 with the constant key or with the setting.

  ```bash
  pnpm e2e:local e2e/program-builder.a11y.spec.ts --project=a11y --repeat-each=5 -g "Copy dialog|Move back|move"
  ```

  **Not explained:** metadata delayed on purpose (50 to 500 ms) rarely or never lost the title. The
  2026-11-30 probes, one of which delayed it 1.5 s, saw no gap either.

- **`htmlLimitedBots: /.*/` was measured and declined** (2026-12-24). It closes the gap, but the page
  then sends nothing until its title is ready, and the day page's title comes from the same reads as
  its content. On a fresh load the day page's skeleton showed later (phone profile, production
  build, 12 paired runs, median differences):

  | Database                             | Skeleton                | Content       |
  | ------------------------------------ | ----------------------- | ------------- |
  | Local                                | 92 ms later (11 of 12)  | 219 ms sooner |
  | 10 ms away (assumed, not production) | 296 ms later (12 of 12) | 112 ms sooner |

  With the network and CPU throttled the medians moved by 20 ms at most, but the browser's simulated
  latency hides part of the server's time. A tap from the picker showed no difference beyond noise.

- **Not patching Next's key either:** the patch would edit a built file of Next's and need redoing on
  every upgrade.
- **What to do:** at each Next upgrade, check whether `getFlightMetadataKey` still builds its key from
  the request's id, and run the command above. **Last checked: 16.5.2, and 16.6.0-canary.34 for the
  bare app; both have the fault.** When it is gone upstream, close this entry. Until then an e2e
  failure on `document-title` whose diagnostic (`e2e/a11y-checks.ts`) shows the tags leaving and
  coming back is this fault; a title that never comes back is not. Don't read the gap off a
  Playwright trace: its snapshots never show a `<title>` that sits in `<body>`, where the first load
  puts it.
- **Impact:** low. No page content moves. In almost every gap in the bare app, Next's route announcer
  spoke the `<h1>` and then the title, so on the day page a save may be followed by the athlete's
  name and then the day. That was read from the announcer's text, not heard with a screen reader.
- **Severity:** low.

### After Clear on the Life row, the old editor stays on screen until the new form arrives (added 2026-11-26, from #830's e2e diagnosis) — ✅ CLOSED 2026-11-29

- **Closed:** on a clear's success `SingleValueAmend` (practice and bodyweight) replaces its form
  with a non-interactive "Cleared" (`AMEND_COPY.cleared`) at once, holds the section's Collapse, and
  claims focus only after that commit, so the claim waits for the new form's field. The row drops
  its done tint while it says "Cleared" (`LOGGED_ROW_CLASS`). `life-section.test.tsx` and
  `bodyweight-section.test.tsx` assert the gap itself (no field, no control, focus never on the old
  field); both fail on the parent.

### After a Save on a single value, Change names the old value until the new tree arrives (added 2026-11-29, from the row-82 UX panel) — ✅ CLOSED 2026-11-30

- **Closed:** a successful Save now HOLDS `SingleValueAmend` (practice and bodyweight) open in its
  saving look (field read-only, ✓ busy, Escape and ✕ inert) until `logged.value` changes, then
  closes onto a Change that names the saved value, where the claim made at success lands. A Save of
  the value already stored closes at once (the prop would never change), and any prop change ends
  the hold, another device's included. No timer, like "Cleared". The editor's docblock ("A Save holds
  the editor until the saved value shows") states it; `life-section.test.tsx` and
  `bodyweight-section.test.tsx` assert the gap, and four of the tests fail on the parent.

### A single value's field stays editable while its save is in flight (added 2026-11-29, from the row-82 UX panel) — ✅ CLOSED 2026-11-30

- **Closed with the entry above:** the field is `readOnly` (never `disabled`, which would drop focus
  and grey the number) while the save is in flight and while it is held, so nothing typed in the
  gap is silently dropped.

### The TEN-2c membership assertion is scoped to resolver-touched rows; the table-wide form may now hold (added 2026-11-30, from #844's review) — ✅ CLOSED 2026-12-07

> **Closed (upkeep).** `db:verify` now asserts the table-wide form beside the scoped one: no global
> `movements` row in the table as (4) read it is outside the curated catalog, whoever wrote it. It
> reads at one point, so a row written after (4) is not seen; the message says so. Mutation `650`
> (V1-1b's simulation keeps its row) reddens it first, with the scoped (4/4) still green. Production
> stays `TEN-2c-1`'s. [Plan](./plans/td-ten-2c-table-wide-membership.md).

- **What & why it's debt:** `db:verify`'s TEN-2c END-STATE MEMBERSHIP (`verify.ts`, "4/4") asserts
  only that every GLOBAL row the resolver returned is a seed or test-library row. The table-wide form
  ("every global row is one") was false while V1-1b's backfill simulation left a raw-SQL global row
  behind. Since #844 that simulation deletes its row once its proofs have run, so the table-wide form
  may now hold. Nobody has probed it.
- **Proposed fix, to weigh:** probe by listing the global rows that are neither library nor seed
  after the membership block. If none, add the table-wide assertion beside the scoped one, with a
  `db:mutations` patch that plants a stray global.
- **Severity:** low (a stronger proof, not a defect; the CHECK and the scoped assertion stand).
- **Probed 2026-12-06 (PGlite, local):** it holds. 24 global rows, all test-library rows, at (4),
  after (4/4) and at the end of the run; with V1-1b's cleanup removed, the table-wide form is the first
  assertion to fail. 📋 **Plan:** [td-ten-2c-table-wide-membership.md](./plans/td-ten-2c-table-wide-membership.md).

### The seed's session timeouts are fired, not awaited, so its first query races them (added 2026-11-21, from CAT-3 A2-ii's rehearsal) — ✅ CLOSED 2026-12-06

> **Closed (upkeep).** `scripts/seed.ts` sets the timeouts through `createDbPool(url, { onConnect })`,
> and pg-pool (3.14.0 in the lockfile) awaits that hook before a new connection's first query; a
> failing hook rejects the caller's connect with its error. `seed.test.ts` proves both on the
> installed pg-pool with a stub client, and that `createDbPool` passes the hook through. Still a
> `SET` per connection, not startup parameters. `migrate.ts` sets no session timeouts, so it had
> nothing to fix.

- **What & why it's debt:** `packages/db/scripts/seed.ts` sets `lock_timeout` and
  `statement_timeout` in `pool.on('connect', …)` with `void client.query("SET …")`, unawaited. The
  seed's first query is then issued on that client while the `SET` is still executing. pg 8 queues
  it, so the timeouts do apply first, but logs `DeprecationWarning: Calling client.query() when the
client is already executing a query is deprecated and will be removed in pg@9.0` (seen in the
  maintainer's production rehearsal, 2026-11-21, and in every `screenshot:ephemeral` run).
- **Impact:** none on pg 8 beyond the warning. **The trigger is pg 9**: once the queueing is removed,
  the seed's first statements could run before the timeouts are set, or fail, on `migrate.yml`'s
  production run.
- **The fix:** set the session state before the first query, awaited. For example, pass
  `options: '-c lock_timeout=5s -c statement_timeout=60s'` where the connection allows it (the
  comment above the handler says a pooler may refuse startup parameters, so check the unpooled string
  is what the seed uses), or wrap `seed()`'s work so each client runs the `SET` first and awaits it.
  Re-check `migrate.ts` for the same pattern at the same time.
- **Severity:** P3; act before any pg 9 bump (Dependabot's PR is the reminder).

### A fixtures seed cannot tell production from a fixtures database before the fresh start (added 2026-11-20, CAT-3 A2-ii) — ✅ CLOSED 2026-11-26

- **Closed by the fresh start (`CAT-3` R2, 2026-11-26):** step 3 erased the household that carried
  `SEED_HOUSEHOLD_PUBLIC_ID`, and step 8's report, read on production after step 7, counted 0
  households and 0 profiles with any `SEED_PUBLIC_IDS` id, hidden rows included (`R4 (1)`). So no live
  production household carries the seed id, and `assertSeedOwnsDatabase` refuses a fixtures seed there.

- **What & why it's debt:** `assertSeedOwnsDatabase` (`packages/db/src/seed.ts`) refuses a fixtures seed
  only on a database where a live household exists and none carries `SEED_HOUSEHOLD_PUBLIC_ID`.
  Migration 0001 wrote that id into every database, and production's family household still carries
  it until CAT-3's fresh start (R2). So a `SEED_FIXTURES=1` run that passed the URL allowlist through
  one of its accepted limits (a production database named `*preview*`, a localhost tunnel) would write
  the global test library and the fixture athletes into production.
- **Impact:** needs an operator mistake past the allowlist; nothing automated sets the flag against
  production (`seed-fixtures-is-contained.test.ts`). `db:verify` pins the gap: the check resolves on a
  freshly migrated database.
- **The fix:** a real marker that only a fixtures database carries (for example, refuse when a live
  `household_members` principal is not the committed fixture principal, after checking the preview
  database passes), or the fresh start itself, which erases the seed-id household.
- **Severity:** low today; it closes at R2.

### A DAL can forward a writer through a wrapper function (added 2026-11-20, narrowed from #779's row by #790)

- **What & why it's debt:** `apps/web/test/program-imports.test.ts` keys each `@mat-plan/db` name by
  its origin and, in a file a row permits, allows a restricted name only as the direct callee of a
  call. A function that calls it is therefore allowed, so a DAL can still publish
  `export const persist = (...a) => saveWorkout(...a)`: the same shape as the allowed
  `cache(async (id) => readWorkoutDraft(id))`, which the rule cannot tell apart. Inside
  `packages/db/src` a wrapper is caught, since it needs a new importer of the writer and the
  importer map (`DB_IMPORTERS`) pins those; this row is the `apps/web` DAL case.
- **Impact:** a file outside the DAL could reach a writer through such a wrapper without the guard
  refusing it. Every writer still takes a `HouseholdScope`, which only the DAL resolves, so the
  damage is limited to a path a reviewer must catch.
- **The fix:** call-graph analysis: follow each exported DAL function to the restricted calls it
  makes, and require that it resolves the caller's household first. Not worth it until a second
  wrapper shape appears.
- **Severity:** low.

### The e2e suite spends about 22 of its household's 25 athlete slots per run, leaving about 3 for retries (added 2026-11-20, from lane C) — ✅ CLOSED 2026-11-30

> **Closed (the maintainer's option B, 2026-11-26; plan
> [td-e2e-athlete-slots.md](./plans/td-e2e-athlete-slots.md)).** While the test session bypass is
> armed, the household athlete cap is `E2E_HOUSEHOLD_ATHLETES` (100), chosen in
> `lib/dal/session.ts` and passed to `createProfile` by `createAthlete`. Production's cap is
> unchanged. ⚠️ Three zod bounds in `packages/shared/src/program/` still assume 25 un-archived
> athletes on one program, and `HOUSEHOLD_FULL` says 25 under the bypass; both are recorded in the
> plan's Risks. The text below is the original record.

- **What & why it's debt:** the e2e database is fresh per run and seeds one household, capped at
  `MAX_HOUSEHOLD_ATHLETES` (25). Specs that add an athlete (`athletes.spec.ts`,
  `form-before-hydration.spec.ts`, `bodyweight-receipt.spec.ts`, `day-navigation.spec.ts`,
  `clear-day.spec.ts`, the program-builder specs and others) now spend about 22 of those slots on a
  fresh run, as lane C counted, and archiving frees none. A retried spec re-adds its athletes, so
  with about 3 slots left a couple of retries in one run reach the cap. Then `createProfile` answers
  `full`, and the retry fails looking like the feature under test broke.
- **Impact:** test-only, but it turns flakes into misattributed failures, and every new add-athlete
  spec shrinks the margin.
- **The fix, one of:**
  - raise the e2e household's cap through the fixture or seed: a test-only household limit, never
    the production `MAX_HOUSEHOLD_ATHLETES`;
  - or have specs reuse athletes: one shared per-run athlete per need, created once, instead of one
    per test.
- **Trigger:** the next spec that adds an athlete must pick one of the two.
- **Severity:** low (test-only; the suite fits today).

### Home's programs lines cost one query per athlete (added 2026-11-19, FAM-1 15 PR 3)

- **What & why it's debt:** `getProgramsByAthlete` is one DAL call, but lane P's
  `athletesOnPrograms` (`packages/db/src/queries/program/athletes.ts`) runs `dayAssignments` once per
  athlete, so Home makes 1 + N queries, N at most `MAX_HOUSEHOLD_ATHLETES` (25).
- **Impact:** none measured; a household has a handful of athletes. On the app's front door the
  queries add up before the tiles render.
- **The fix:** if Home's LCP suffers, batch `dayAssignments` with `profile_id IN (...)` and group in
  memory, keeping `currentPrograms`' order rule unchanged (the Programs list shares the read).
- **Severity:** low.

### The rail's focus restore is unverified with iOS VoiceOver on a tablet (added 2026-11-30, from #851)

- **What & why it's debt:** after a switch between athletes from the nav rail, the rail returns focus
  to the clicked link, but only if focus was in the rail and no pointer was pressed since
  (`components/layout/nav-rail-memory.tsx`). VoiceOver's double-tap on iOS sends touch and pointer
  events, and Safari does not focus a link on a tap, so on a tablet wide enough to show the rail
  (`lg`) the restore may never run. Nothing in CI can see it: jsdom has no VoiceOver and Playwright's
  WebKit is not installed.
- **Impact:** low. A VoiceOver user's focus lands where Safari puts it after a navigation, as before
  #851; nothing is lost.
- **To settle it:** on an iPad in landscape, VoiceOver on, double-tap another athlete in the rail and
  note where focus lands. If on `<body>`, consider not expiring the flag on a `pointerdown` whose
  `pointerType` is `touch` when the target is in the rail.
- **Severity:** low.

### The day page's loading skeleton still guesses the switcher row when the tab remembers no usable athletes (added 2026-11-17, FAM-1 12c; narrowed 2026-11-30)

- **What & why it's debt:** since 2026-11-30 `apps/web/app/p/[profileId]/loading.tsx` draws the
  athlete switcher row below `lg` from the nav rail's tab memory
  (`apps/web/components/layout/nav-rail-memory.tsx`): the same pills the page renders, or no row for
  a household of one. It falls back to the old 44px bar wherever the memory does not hold the
  athlete being opened: a hard load (empty memory), an archived athlete's day, an athlete just added
  on another device, and an athlete just restored in this tab (`app/p/new/add-athlete-form.tsx`
  opens them with `router.replace`). 44px stays the default: one row, the common case. Memory that
  does hold that athlete is trusted even when it is stale elsewhere: another athlete added, archived
  or renamed on another phone draws the row as this tab last saw it, so the row can be wrong on
  landing. The `<h1>` bar is a guess too: `h-9`, one line, so a name that wraps to two lines on a
  phone still moves the page on landing.
- **Impact:** low. On those paths only, the content below the header moves when the page replaces
  the skeleton: up 52px for a household of one, down where the pills wrap to two rows. Stale memory
  can be worse than the old bar: from four athletes to three, where the pills stop wrapping, the
  page moves up 52px where the 44px bar happened to match. Nothing has measured it against the CLS
  budget.
- **The fix:** none planned for the memory-less paths, which are rare and are a first paint or a
  return from an archived athlete. For the `<h1>`, the name is in the memory too, and could size the
  bar the same way.
- **Severity:** low. Maintainer, 2026-11-17: "Add to tech-debt".

### Two shell-wrapper walks (added 2026-11-17, DX-18 1b; narrowed 2026-11-21)

- **What & why it's debt:** two walks unwrap `sudo`, `env`, `timeout`, `xargs`, `bash -c`, `find
-exec` and the rest. `.claude/hooks/shell-commands.mjs` serves the guards that apply in every
  directory (`guard-process-kill.mjs`, `guard-hook-skip.mjs`, since 2026-11-21); the main-checkout
  guard keeps its own loop in `analyzeSegment`, fused with git-specific state (the directory, `GIT_*`
  env, `-C`, and since 2026-12-09 shell variables), so lifting it is a refactor of a ~1,100-line guard.
- **Impact:** a wrapper added to one walk (a new `pnpm` form, `parallel`) is missed by the other, so
  the main-checkout guard and the other two can disagree about a command. Seen once: both walks read
  an assignment after a keyword (`then HUSKY=0 git commit`) as the command name, and the fix had to
  be made twice ([plan](./plans/td-narrow-main-checkout-guard.md)).
- **The fix:** have `guard-main-checkout.mjs` consume `shell-commands.mjs`, with a callback for its
  per-segment git state, and run `hooks.test.sh`'s wrapper cases against all three guards.
- **Severity:** low. All three guards are best-effort and say so; each wrapper has a case in
  `hooks.test.sh`.

### The seed's ramp-target expansion reads every household's kid profiles (found 2026-11-16, by lane A outside its diff) — ✅ CLOSED 2026-11-18

- **Closed by `OPS-2` PR 1:** the expansion and `CALISTHENICS_RAMP_SCHEDULE` are deleted (plan D4, the maintainer's Q6), so no seed writes `ramp_targets`; `verify/seed.ts`'s Proof A counts the table after a production seed.

- **What & why it's debt:** `packages/db/src/seed.ts` expands `CALISTHENICS_RAMP_SCHEDULE` into
  `ramp_targets` rows for every profile with `kind = 'kid'`, with no household predicate and no
  `deleted_at IS NULL`. The seed runs on every push to `main`. The schedule ships empty
  (`packages/shared/src/ramp-schedule.ts`), so it writes nothing today.
- **Impact:** none while the schedule is empty. The day it is filled, the next deploy writes ramp
  targets for the kids of every household in the database, archived athletes included: one
  schedule written to every household's kids, by a path with no scope.
- **Fix:** the ramp card and its read leave the app at FAM-1 step 12f (plan D21). Remove the
  expansion from the seed in the same change, or scope it to the seeded household and to live
  profiles if the ramp is kept. Either way before the first outside family is invited.
- **Severity:** low today, high the moment the schedule has a row. Owner: lane A (`seed.ts` is its
  file), with step 12f.

### A day-taken insert can throw when the day is cleared in the same instant (found 2026-11-16, V1-24 3b-life panel) — ✅ CLOSED 2026-11-17

- **Closed:** `writeCheckinEntries` and `insertBodyweightEntry` re-run the insert once, for exactly
  the items no outcome explains, before they throw. `db:verify` stages the race on PGlite with a
  statement-level `AFTER INSERT` trigger that hides the holder inside the skipped insert
  (`verify/single-values.ts` → `verifyDayTakenRace`); mutations 420 and 421 remove each retry.
  Since 2026-11-19 `verifyRetryLandsOnTakenDay` also stages a third phone holding the day again
  before the retry (a `BEFORE INSERT` statement trigger), so a retry must answer `day_taken`;
  mutations 422 and 423.
  A second miss still throws: for a check-in, a reused `public_id`; for a weigh-in, a replay of a
  hidden one, a `client_id` already used by another metric or profile, or an evening-only day.

- **What & why it's debt:** `writeCheckinEntries` (a practice) and `insertBodyweightEntry` (a
  weigh-in) are skipped by their day index when another live row holds the day, then re-read to say
  why. If that other row is cleared between the skipped insert and the re-read, nothing holds the day
  or the id, and the writer throws (`neither inserted nor held`), so the person sees `error.tsx`.
- **Impact:** low. It takes a second phone's ✓ within milliseconds of a clear on the same athlete's
  same day, in a one-household app; a reload logs normally. Bodyweight has had it since #442, practice
  since its clear (3b-life-a).
- **Fix:** re-run the insert once for exactly those items before throwing. Provable on PGlite only
  with a statement-level `AFTER INSERT` trigger that hides the holder inside the insert (the
  correctness lens's stage), which costs more than the race; build it if it is ever seen.
- **Severity:** low. **Accepted** _(V1-24 3b-life plan, 2026-11-16)_.

### A failed query's params reach Vercel's runtime logs (found 2026-11-16, #447 privacy review)

- ✅ **CLOSED 2026-11-17 (`V1-9b` B1-2):** every DAL write now rethrows through
  `apps/web/lib/dal/quiet-db-errors.ts`. The row stays because code comments cite it by name.

- **What & why it's debt:** drizzle wraps a failed statement in a `DrizzleQueryError` whose message
  is `Failed query: …\nparams: …`. `apps/web/lib/sentry-scrub.ts` strips it before Sentry, but Next
  writes the error with `console.error` to Vercel's runtime logs (24 hours), so the row's values (a
  weigh-in, a note, how a session felt) land there. Any DB failure does this; a migration's deploy
  window makes it predictable (FAM-1's `0024` fails every log insert until applied).
- **Impact:** medium on privacy, low on likelihood today: FAM-1 merges migrations when nobody is
  logging, and the inventory (§8, Vercel row) and runbook say so.
- **Fix:** strip `params` (and a 23514's `detail`, the CHECK-violation row) from errors before Next
  logs them, at the one place they are thrown up to `error.tsx`; with a test.
- **Severity:** medium (closed).
- **Gate (added at FAM-1 4b):** fixed before the step that makes save-workout reachable (6a's writer
  behind a screen). 0025 adds `prescriptions.notes` (up to `FREE_TEXT_NOTE_MAX` characters an adult types per exercise, which
  can hold health detail about a child), so the first failed save would put that text in the log.
- **Partly fixed (FAM-1 7a-i, 12b):** a program write's error (create, rename, save a workout), and
  since 12b a day row write's (log, un-tick, re-tick), is rethrown by
  `apps/web/lib/dal/quiet-db-errors.ts` (shared since 12b, moved out of `lib/dal/program/`) with only
  the operation, the error's type, the SQLSTATE and the stack's frame lines, so the gate above is
  met. **Closed by `V1-9b` B1-2:** every write in `lib/dal/entries.ts` and `lib/dal/profiles.ts`
  (thirteen functions, one call each, re-counted 2026-11-21 when LEGACY-1 C1 deleted the legacy
  strength DAL), pinned by `lib/dal/writes-quiet-errors.test.ts`. The scope
  read (`household.ts`), whose parameter is the Clerk user id, rethrows a `DbWriteError` too
  (`household.test.ts`). The other reads stay unwrapped; their parameters are ids and a day.

### `drizzle-kit check` is not run anywhere, though AGENTS.md listed it as a CI gate (found 2026-11-16, #428 review) — ✅ CLOSED 2026-11-19

> ✅ **Closed (2026-11-19):** `pnpm --filter @mat-plan/db db:check` runs first in `ci.yml`'s DB step
> and in `pnpm verify` (`db:check`). Checked on drizzle-kit as pinned: a snapshot given its
> neighbour's `prevId` makes it exit 1 ("… are pointing to a parent snapshot … which is a
> collision"), and a clean tree exits 0. ⚠️ It passes a snapshot whose `prevId` is its own `id` (#139).
> Since 2026-11-19 `snapshots:check` catches that on every event and in `pnpm verify`
> ([plan](./plans/dx-snapshot-chain-script.md)); before, only the PR-only forward-only guard did. The entry
> is kept for its history (its Fix line's `check` script is named `db:check`).

- **What & why it's debt:** `packages/db/package.json` defines a `check` script (`drizzle-kit
check`), and AGENTS.md → "Database / migration PR rules" named it first among the CI gates since
  the bootstrap commit. No workflow and no `pnpm verify` step runs it. It is the check that reports a
  snapshot chain two migrations both claim as parent, so the forward-only guard's inline chain check
  in `ci.yml` is the only backstop for that collision. AGENTS.md no longer claims it (this entry's
  PR); the gate table above did not list it either.
- **Impact:** low today. Two FAM-1 lanes now share the migration queue, which is when parent
  collisions happen, and the inline chain check and the journal-order check (#428) catch the cases
  seen so far.
- **Fix:** wire `pnpm --filter @mat-plan/db check` into `ci.yml`'s DB step beside the drift guard,
  or delete the script and say the inline check is the gate. One PR either way.
- **Severity:** low.

### The preview database can skip a migration main later merges (found 2026-11-16, #428 review) — ✅ CLOSED 2026-11-30

> **Closed by the documented fix** (the entry's own "Fix"): `migrate-preview.yml`'s comment and
> [runbooks.md](./runbooks.md) → OPS-1 now say a preview refreshed from a branch is reset from `main`
> afterwards ("Standing: reset the preview database"), and why; the runbook no longer suggests
> dispatching the preview workflow from a branch, which the workflow's comment already forbade. The
> skip itself is how drizzle orders migrations and is not changed; a preview that was never refreshed
> from a branch is unaffected. The text below is the original record.

- **What & why it's debt:** `.github/workflows/migrate-preview.yml` documents refreshing the
  preview database from a branch by running `packages/db/scripts/migrate.ts` locally against the
  preview direct string. That records the branch migration's journal `when` as the preview's newest
  `created_at`. drizzle applies a migration only when its `when` is later than that, so a migration
  from main with an older `when` that merges afterwards is skipped on preview with no error. A branch
  migration later regenerated (the journal-order recipe in #428) has a new `when` and hash, so it
  applies a second time on preview after it merges.
- **Impact:** the preview database is seed-only (OPS-1), so no person's data is affected; a preview
  can run on a schema that disagrees with main's until it is reset.
- **Fix:** say in the workflow comment and the OPS-1 runbook section that a preview refreshed from a
  branch is reset from main afterwards, or stop recommending the branch refresh.
- **Severity:** low.

### Older days have no in-app fix (added 2026-11-15; the callerless-code half closed by LEGACY-1, 2026-11-26)

- **What & why it's debt:** days before yesterday are read-only, and the page states no way to fix a
  wrong value there; the route is a correction (`db:correct`). Acceptable while one household uses
  the app.
- **Closed half:** the callerless code FAM-1 12f left in the packages is deleted
  ([LEGACY-1](./plans/legacy-1-retire-strength-path.md), A through C2b). `lib/entries/entry-label.ts`
  stays, by recorded decision D21: it words an old entry.
- **Fix:** revisit the older-day recovery path before FAM-1 slice 3 opens the new page to the
  household, or before a second household.

### Small leftovers after LEGACY-1 (added 2026-11-26, LEGACY-1 C2b)

- **What & why it's debt:** three body-only leftovers found during the deletion, none worth a PR alone:
  - `DAY_ROLE_TO_SESSION_TYPE` (`packages/shared/src/programming.ts`) is read only by
    `apps/web/lib/programming/contract.test.ts` and a comment in `packages/db/src/schema.ts`, whose
    "writer/action-enforced" invariant is out of date: nothing writes `sessions.day_role` now;
  - `DROPPED_GLOBAL_SLUG_UNIQUE` in `packages/db/src/writers/movement-catalog.ts` is unused; its
    docblock still describes a `catch` that TEN-2d deleted;
  - `EntryDTO.sessionDayRole` (`apps/web/lib/dal/entries.ts`) is selected for the day page and
    rendered nowhere.
- **Fix:** delete each (and the schema comment's claim) in the next PR that touches the file.
- **Severity:** low.

### Columns the legacy strength writer was the last to write (added 2026-11-26, LEGACY-1 C2b)

- **What & why it's debt:** LEGACY-1 deleted the old strength writer, the last code that wrote
  most of these, and the adherence read. Nothing writes or reads them now, beyond the export,
  erasure, `db:verify` and the one reader named below:
  - `ramp_targets`, last read by `weeklyAdherenceRows` (deleted); the old writer never wrote it;
  - `sessions.day_role` and `feel`. `day_role` still has one reader: `listEntriesForDay`
    (`apps/web/lib/dal/entries.ts`, the day page's read) selects it into `EntryDTO.sessionDayRole`,
    which nothing renders;
  - `supersets.label` and `note`;
  - the NULL arm of `entries.prescribed_snapshot`;
  - inserts into `uq_entries_superset_order`.

  `sessions.client_id` and `supersets.client_id` are server-minted now, so their indexes no longer
  arbitrate a replay.

- **Why not dropped, column by column** (corrected 2026-12-10: this said the export reads all of
  them; it reads two):
  - `sessions.day_role` (the strength log's `session_type` column) and the NULL arm of
    `entries.prescribed_snapshot` (the export's fallback join, `apps/web/lib/dal/export.ts`) are
    **exported**, so they wait on a change to the export that stops carrying them;
  - `sessions.feel`, `supersets.label` and `note`, `ramp_targets` and the superset-order inserts
    are **not exported** ([data-inventory.md](./privacy/data-inventory.md) §6). They wait on the
    maintainer's count of the values production still holds, taken after Beta 1's G1a migrations
    have applied; a zero count lets them go.
- **Fix:** a separate expand→contract change per column, once its trigger above has fired
  ([plan](./plans/legacy-1-retire-strength-path.md) → "Left in the schema"). Held, not planned
  now (board, 2026-12-10): the values are the families' own and nothing new accrues.
- **Severity:** low.

### The day resolver's proof seeds the week, prescriptions and assignments by direct insert (added 2026-11-16, FAM-1 step 12a-i; reworded at 12a-ii)

- **What & why it's debt:** `packages/db/scripts/verify/day-plan.ts`'s seeder writes the week
  (`block_day_workouts`), prescriptions with their quantities, and assignments with their seven
  weekday rows by direct `INSERT`. Programs and workouts go through `insertProgramBlockOwnedBy` and
  `insertWorkoutOwnedBy`; entries through the real row writer. **The reason is not that lane P's
  writers are missing** (`saveWorkout` and `saveWeek` are merged): the seeder writes ids that run
  OPPOSITE to `idx`, so an order taken from ids goes red, and `saveWorkout` cannot insert a reversed
  draft, since `supersetsAreWellFormed` refuses a reversed group.
- **What keeps it honest (12a-ii):** every replay first saves each seeded workout through
  `saveWorkout` unchanged and requires the resolved day not to move (the calibration step), so a
  difference between the seeder's rows and the writer's fails there. The replays then make their
  edits with the real writers.
- **Impact:** a rule a writer enforces that the calibration does not exercise (the week's slot key,
  a put-on's weekday rows) can still differ from what the seeder writes.
- **The fix:** none planned. `seedProgramFixtures(db, scope)` takes no `world`, so it cannot seed
  12a's several worlds; the earlier "fold it in at 6c" fix is struck.
- **Severity:** low. Test-only, one file.

### The nav rail unmounts during a switch between athletes (added 2026-11-13) — ✅ CLOSED 2026-11-30

- **Closed** ([plan](./plans/td-nav-rail-memory.md)): the rail remembers its athletes in tab memory
  (`components/layout/nav-rail-memory.tsx`), written by the real rail's shell and the picker, and
  `AppShell`'s busy column draws the same `NavRail` from it, with the opened athlete (the
  `profileId` param) or Programs marked. A keyboard switch keeps focus in the rail. The memory is
  forgotten at sign-out and on the sign-in page, and is not drawn when it does not hold the clicked
  athlete. `app-shell.test.tsx` mounts and unmounts the shell, then renders the real `loading.tsx`
  (fails on the parent: no navigation); `e2e/a11y.spec.ts` holds the navigation's request and
  asserts the rail, its marking and focus inside it. The shell's "no client boundary" rule is
  amended to two client leaves (maintainer, 2026-11-30).

- **What & why it's debt:** clicking an athlete in `UI-5`'s rail changes the `[profileId]` segment,
  so Next renders `app/p/[profileId]/loading.tsx` for it — `<AppShell busy>` with no athletes. The
  **frame** is held (that is what the `busy` placeholder is for, and it is what stops the column
  jumping), but the rail's **content** — the thing the user just clicked — blinks out and back for
  the length of the round trip. Layout-stable, so not a CLS regression; it is the eye's anchor
  disappearing.
- **Why it is not fixed in `UI-5`:** the cure is structural. A Next **layout** wraps `loading.js`
  and would hold the rail across the switch for free, but `UI-5`'s plan rejected a layout seam for
  recorded reasons (a layout cannot read the pathname, cannot pass data to children, and uncached
  data in one blocks navigation). The other option — a route group giving `/p` its own boundary and
  dropping the day-subtree fallback — trades the skeleton away on a slow connection.
- **Where it belongs:** no PR is scheduled for it now. `PICK-1` PR 4 was to mount into the strength
  form, which FAM-1 12f deleted (#725), so settle it in the next PR that touches the day page's
  `loading.tsx` or `AppShell`'s grid.

### A refusal on the add or rename form, submitted before hydration, re-renders a blank form (narrowed 2026-11-19; added 2026-11-10) — ✅ CLOSED 2026-12-12

> **Closed (tech-debt-2), by the v2 [plan](./plans/td-unhydrated-refusal.md).** A refusal on add or
> rename now echoes what was typed (`ActionState.typed`, on six named branches; never on a refusal
> that must match the no-session answer), and both forms mount from it: the field keeps the text, the
> radio stays checked, the duplicate or stale callout shows, and the refusal's target carries the
> native `autofocus`. At hydration the form focuses that target only if nothing else has focus, and
> otherwise says "Not saved. Check the message on this form." in a polite region
> (`app/p/[profileId]/use-arrival-focus.ts`). A Restore tapped before hydration answers at the top of
> `/p/new`. Text typed before hydration is copied into state at mount, on these two forms. A rename
> that arrived by POST navigates with `replace`, never `back()`. Proofs: `profile-actions.test.ts`,
> the two forms' server-render and hydration tests, and `e2e/form-before-hydration.spec.ts` at
> 360x640. **Not closed, kept here:** Chromium (e2e) is verified; iOS Safari, VoiceOver and TalkBack
> are not, and the maintainer's device check is owed. Every OTHER form keeps #361's behaviour (text
> typed before hydration can be overwritten by the next re-render). A reload after a native POST asks
> to resend the form; every case is data-safe (a refusal refuses again; Restore and an unchanged
> rename write nothing), so it is not changed. The text below is the original record.

- **What was here, and what changed.** The entry recorded that an unhydrated submit of `/p/new`
  never reached its Server Action, cause unknown. **Cause found and fixed 2026-11-19**
  ([plan](./plans/td-form-before-hydration.md)): `Referrer-Policy: no-referrer` made browsers send
  the native POST with `Origin: null`, which Next's Server Action check refused. It is now
  `same-origin`, and `e2e/form-before-hydration.spec.ts` submits the add form with the chunks
  blocked. Four routes behave differently now: `/p/new`, `/p/[id]/edit`, `/p/[id]/routine` and
  `/settings`. The day page's log forms wrap their action in a client closure, so they always waited
  for hydration and are unchanged.
- **What is left:** a REFUSAL on add or rename, submitted unhydrated, re-renders the island fresh.
  The typed name is gone (the add's `name` starts `''`; the rename's seeds from the stored name), so
  the duplicate callout cannot match its folded name, and the form shows no message. The rename's
  `stale` refusal (2026-11-20) is lost the same way: unhydrated, the field re-seeds from the stored
  name, so a second Save is a replay that answers "Name saved." for the stored name, and the parent's
  typing is gone (nothing is overwritten). Nothing is
  written. This is the state the reverted a-1d fix handled (`typed`/`chosenKind` on the envelope),
  reverted only because the POST never arrived; that reason is gone.
- **Smaller, harmless, recorded:**
  - a late-hydrating rename success runs `router.back()` to the pre-submit edit page;
  - an unhydrated archive on `/settings` gets no Undo or announcement (Restore still works);
  - an unhydrated add's `RedirectType.replace` is a plain redirect, so Back reopens `/p/new`, and
    the duplicate check is the backstop;
  - an unhydrated routine Save re-posts the server-rendered order (a no-op);
  - an unhydrated submit after the Clerk session token expires is refused and lands on `/sign-in`
    with nothing written, since clerk-js is what refreshes the token.
- **The fix, when taken:** restore the a-1d envelope seed (`typed`, `chosenKind`) for the add and
  the rename, each with an unhydrated e2e of its refusal. `profile-actions.ts` is owned by
  `write-path.md`.
- **Planned and parked (2026-11-20).** A v1 plan went through a correctness and a UX lens:
  [plan](./plans/td-unhydrated-refusal.md), with its review log. Seeding the form from an echoed
  `typed` works on the native re-render, but the full fix also needs native `autofocus` so the
  refusal is seen before hydration, no focus theft at hydration, Restore's unhydrated answer, and the
  byte-identical refusal matrix kept. The log lists v2's shape.
- **v2 plan in review (2026-12-12).** Un-parked for the plan only (board, 2026-12-12):
  [plan](./plans/td-unhydrated-refusal.md), v2 above v1. It adds one gap v1 missed: an unhydrated
  `stale` rename answer is never latched, so the echo must seed the stale callout too, or a plain
  Save would overwrite the newer name. Implementation is a later claim, after the plan merges.
- **Trigger:** a report of a blank form after a refusal on a slow phone, or the next PR that
  changes the add or rename form.
- **Severity:** low (a refusal path, a slow phone, nothing written).

### The route announcer sometimes says the athlete, not the day (added 2026-11-21) — 🟡 SHIPPED, DEVICE CHECK OWED

> **Shipped 2026-11-30, open until heard** _(maintainer, 2026-11-30)_. The day nav now says the
> day itself: `app/p/[profileId]/day-nav-live.tsx` writes `dayTitle` to a polite region 200 ms after
> a page turn, and keeps focus on the arrow pressed into a date bound. Plan:
> [td-day-route-announcer.md](./plans/td-day-route-announcer.md). **Owed:** a device check on
> VoiceOver (and TalkBack if a device exists), normal network and Slow 3G: one ordinary turn, one
> bound turn with the focus move, three quick turns, whether VoiceOver re-reads the relabelled
> arrow, whether a focus ring shows after a plain tap, whether "dimmed" / "unavailable" is heard at
> a bound (Next's assertive alert lands milliseconds after the focus speech and may cut it off), what
> a second press on the bound arrow says (expected: nothing), and how "Sat" and "·" are read. Close this
> entry when it is recorded. The text below is the original record.

- **What & why it's debt:** #798 titled the day page with its day so Next's route announcer would
  say it on arrival and on paging. Next's announcer (`app-router-announcer.js`, Next 16.4) reads
  `document.title` once when the router commits the new tree, and falls back to the page's `<h1>`
  when the title is empty. The title is streamed metadata (it arrives after the shell), so on a
  slow render the announcer reads the `<h1>` and says the athlete's name instead of the day. Seen on
  CI: run 44908009063 (#809, no app code), attempt and retry, the node held "Athlete One".
  ⚠️ **Two ways it goes wrong**, by what `document.title` holds at that moment: **empty** → it
  reads the `<h1>` (observed); **still the old title** → it says nothing, or the old day again
  (inferred from the code, not observed). It announces only a title that differs from the last.
- **Impact:** low. The name is already on screen (no D8 leak), and the tab's title is right; a
  screen-reader user paging days sometimes hears the athlete instead of the day.
- **Proposed fix:** an in-page polite `Announcer` that says `dayTitle(day, today)` when the viewed
  day changes, so the day is always said. ⚠️ It double-speaks whenever Next's own announcement is
  right, so it needs a UX check and the maintainer's call. Not `htmlLimitedBots: /.*/`, which would
  hold every page's shell until its metadata resolves, app-wide.
- **Severity:** low.

### The day page has no static title, so every navigation onto it announces "mat-plan" (added 2026-11-09) — ✅ CLOSED 2026-11-20

> **Closed (FAM-1 day-page a11y, 2026-11-20).** The day page's title is its day line, short
> (`dayTitle`: "Today · Fri, Nov 20"), from `generateMetadata` over the page's own `cache()`d
> resolver, so the look-ahead fallback agrees. Never the name (D8). The routine page and the
> picker, the two other untitled pages, got plain titles in the same PR. ⚠️ **Known limit:** two
> athletes on the same day share a title, so switching between them is not announced (the route
> announcer reads only a title that changes); focus stays on the athlete link just tapped, which
> reads the name. The rename confirmation is the day, not the new name, for the same reason. The
> text below is the original record.

- **What & why it's debt:** `app/p/[profileId]/page.tsx` exports no `metadata`, so `document.title`
  stays the root layout's `APP_NAME`. Next's App Router announcer speaks the title **when it changes**
  — so a client navigation onto an athlete's day page announces _"mat-plan"_, and focus is left on
  `<body>`.
- **What it already costs:** `PROF-1 a-r`'s rename confirmation. `rename-form.tsx` reasons that the
  day page's `<h1>` (the new name) is the confirmation a screen-reader user gets on return; they do
  not hear it. `a-1`'s add has the same shape — a server redirect onto the same page.
- **The fix:** a static `metadata.title` such as "Today" — ⚠️ **never the athlete's name** (D8: a name
  in a title leaks into browser history, tab lists and screen shares). One line, but it is a day-page
  edit and belongs to whichever chunk next touches that file deliberately.

### An athlete with no logged months exports an empty zip, indistinguishable from a failed download (added 2026-11-08) — ✅ CLOSED 2026-11-20

> **Closed by decision** (maintainer, 2026-11-20: "Accept as is, close the row"). PROF-1 b's N3
> already shipped the control half: `ExportControl` shows "Nothing logged yet, so there is nothing to
> export." and no link when an athlete has no history, in Household settings and on the day page. A
> direct hit on the export route (a stale tab, a bookmark after Clear this day) still downloads an
> empty zip, and that is accepted. The text below is the original record.

- **What & why it's debt:** `apps/web/lib/dal/export.ts` builds one entry per month that has rows; an
  athlete with none yields `buildZip([])`, which is a valid but **EOCD-only** archive — iOS Files
  opens it and shows nothing, and the person cannot tell that from a download that failed. Nothing
  says "there is nothing to export yet".
- **Why it surfaces now:** pre-existing since `V1-13b`, but `PROF-1 b` puts a **per-row export
  control** in Household settings beside the Archived list — exactly the athletes most likely to have
  no history (a typo'd row, a test profile someone archived rather than deleted). The control makes a
  dormant edge case reachable in one tap.
- **Found by:** the UX trust lens on `PROF-1 b`'s plan (2026-11-08), reading `export.ts` rather than
  the plan. Recorded there as `bB17`, deferred out of `b` deliberately: it is not `b`'s defect and
  fixing it means deciding what the export route should _do_ (a 204, a one-row CSV with headers, or a
  disabled control with a reason), which is a product call rather than a bug fix.
- **The fix, when taken:** decide the empty case once in the export route, and state it in
  [notice.md](./privacy/notice.md)'s "Getting your data out" section so the published promise matches.
  The cheapest honest version is to render the control **disabled with a reason** when the athlete has
  no months, which the settings page already knows.

### Nothing measured how much JavaScript ships (added 2026-11-06) — ✅ CLOSED 2026-11-19 for bytes

> ✅ **Closed by `PERF-1` (b)** ([plan](./plans/perf-1-bundle-size.md)): the `quality` job's "Bundle
> size" step measures each route's first-load client JS and the client chunks no route loads first
> (the lazy row; until 2026-11-20 it summed every chunk), compares them with the PR's base, built
> in the same CI run, and fails growth past the tolerance (until 2026-12-11 it compared them with
> a committed `.github/bundle-baseline.json` and failed a move either way). What it
> measures and does not, and the tolerance, are in `check-bundle-size.mjs`'s header.
> **Still unmeasured:** total distinct client JS. A bundler regrouping that copies shared code into
> several route groups costs a re-download between those pages, and no row sees it. A split can
> even read as a win: most routes' first loads shrink while the total grows.
> Re-measured 2026-12-13 on `a0db2c37` (two identical local builds): the program builder's copy
> (`BUILDER_COPY`) sits in one 36 KiB chunk that all five program routes share, plus a 21 KiB copy
> that only Add athlete (`/p/new`) loads, through `add-athlete-form.tsx`'s `BUILDER_COPY.programs`.
> The day page loads neither on first load, and imports nothing that could load one later (nothing
> under `app/p/[profileId]`, `components/day` or `components/layout` imports a `program-builder`
> module). So the four-group split #798 set off is gone. The obvious fix, importing
> `PROGRAMS_LABEL` there instead, makes it worse: the bundler then splits the copy four ways,
> `/programs` 19 KiB, `/programs/[programId]` 20 KiB, the two workout pages one shared 23 KiB, and
> `/design/program` 40 KiB, so moving from the list to a program to a workout downloads it again at
> each step. Leave that import alone unless a build shows the program routes still sharing one
> chunk after the change. To check: build, then find which `.next/static/chunks/*.js` hold
> `+ Create a program`, `Checked off in one tap.` (with the period) or `e.g. Heavy A`, and which
> routes list them in `.next/diagnostics/route-bundle-stats.json`.
> ⚠️ **The entry's premise changed under it.** It said `next build` prints First Load JS per route;
> Next 16 removed that column. The guard reads `.next/diagnostics/route-bundle-stats.json`, which is
> undocumented, so a Next bump that drops or reshapes it makes the step exit 2 and name the file.
> **Still unmeasured:** the CWV timings themselves (real-user p75 is `PERF-1` (a), lab scores are
> `PERF-2`).

### A signed-out request is proved at runtime only on the no-Clerk branch (found 2026-11-05, AUTH-1 1d; narrowed 2026-11-20)

- **What & why:** AUTH-1 1d deleted three runtime proofs that a signed-out request is refused,
  because the e2e harness armed a principal process-wide (`E2E_SESSION_BYPASS_USER_ID`, `lib/env.ts`).
  A second, un-bypassed e2e server restored them on 2026-11-20 ([plan](plans/td-signed-out-e2e.md)).
  That server has no Clerk keys, as neither harness does, so it takes the **dark** branch: `getCurrentUser()` returns
  `null` at `lib/dal/session.ts:77` before `auth()`, and the proxy returns before `clerkMiddleware()`
  is composed (`proxy.ts:172`).
- **Impact:** what is runtime-proved is the refusal from `null` onward: every protected page sends a
  stranger to sign-in, a real Server Action POST is refused and writes nothing, and the export answers
  a member and refuses a stranger. What stays **unit-proved only** is the configured branch: the
  Clerk-composed proxy, and a real `auth()` answering no `userId` (`session.test.ts:66`, `:174`,
  `:194`).
  - 🔴 **Do not cite "no unauthenticated request reaches the DB" as a property this SUITE
    demonstrates**, on either branch. A missing session and a missing permission are refused
    byte-identically by design, so no runtime proof can show which layer refused, or that nothing was
    read. That stays unit-owned (`app/p/[profileId]/actions.test.ts`). It was cited that way in
    `docs/plans/ai-1-nl-logging.md`'s spend argument.
- **Fix:** Clerk development-instance keys on the e2e job, for the signed-out server only, so it
  takes the configured branch. **Not now** _(maintainer, 2026-11-20: "no Clerk keys in CI")_: it
  would put a live secret on a job that runs PR code, and Clerk's network in every e2e run.
- **Severity:** P3. Production is protected by the unit-proved checks; this is the runtime evidence
  for one branch.

### The `mp_gate` tombstone is removable on 2027-02-04 (added 2026-11-05, AUTH-1 1d)

- **What & why:** `apps/web/proxy.ts` → `withRetiredCookies` appends a `Max-Age=0` `Set-Cookie` for
  `mp_gate` whenever a request still carries one, so a browser holding the retired gate cookie is
  cleared rather than left to expire.
  ⚠️ **The date is a convenience, NOT an expiry calculation, and an earlier draft of this row got that
  wrong.** It claimed no holder could remain past "the cookie's three-month-ish practical session
  horizon". There is no such horizon: the gate set `maxAge: COOKIE_MAX_AGE` = **one year**, and a
  browser keeps a `Max-Age` cookie for its full lifetime whether or not the site is visited (Chrome
  caps at 400 days). The last deploy that could set one was 2026-11-05, so a holder can still be
  sending it on **2027-11-05**. Removing the tombstone on 2027-02-04 therefore leaves some browsers
  carrying a dead cookie — **which is harmless, and that is the actual justification**: nothing reads
  `mp_gate`, no code branches on it, and its value was only ever a hash of a deleted secret. Pick the
  earlier date to delete the code sooner, or 2027-11-06 to clear every holder first; do not repeat
  the expiry claim.
- **Impact:** trivial. One `if` and one header append on matched responses where the cookie is present;
  nothing for an ordinary visitor (`proxy.test.ts` has the negative case).
- **Fix:** on or after **2027-02-04**, delete `RETIRED_GATE_COOKIE`, `withRetiredCookies`, its call in
  `proxy()`, and the tombstone cases in `proxy.test.ts` (no count here — `proxy.ts` says why). ⚠️ Deleting the function but leaving
  `proxy()`'s return unwrapped is the whole change — do not also narrow `proxy()`'s return type back
  to `NextResponse`, which is wrong for an unrelated reason (`withClerk`'s auto-proxy branch).

### `@clerk/nextjs` version citations drift silently across the tree (found 2026-11-05, AUTH-1 1d PR 0) — ✅ CLOSED 2026-12-07

> **Closed (upkeep), option (a).** Every present-tense Clerk SDK version citation outside
> `docs/changelog/` and `docs/plans/` (thirteen in `apps/web`, two in `docs/runbooks.md`, one in
> `.github/SECURITY.md`) was re-read against the installed `@clerk/nextjs` 7.10.10 and
> `@clerk/shared` 4.50.0. The claims hold, except the nonce path in `proxy.ts` and the middleware
> quote in `proxy.test.ts`, whose wording was corrected. Each records the version it was last
> re-read at, except the runbooks consent line, which makes no read claim. The inventory's Clerk row
> and this file's CDN entry make no vendor-behaviour claim either, so they only drop the version.
> Dated history keeps its version: `plan.md`'s chunk 1a record, `data-inventory.md`'s 2026-10-16
> log entry and the 2026-12-01 lesson in `lessons.md`. Option (b), a guard comparing citations with
> the lockfile, is not built: it is a new check and would need a plan. The text below is the
> original record.

- **What & why:** roughly twenty comments and docs name the installed Clerk version in **present
  tense** — "at the pinned `7.9.15`", "not exported from any public entry at `7.9.15`" — and a
  Dependabot bump changes the lockfile without touching one of them. After #332 (7.9.19 → 7.9.22) the
  tree cited **three different versions at once**, and `docs/privacy/data-inventory.md` disagreed with
  itself between lines 21 and 391. Nothing catches it: the strings are prose.
- **Impact:** low severity, real cost. These citations exist precisely because the claims were
  _verified by reading the vendor's source_, so a reader who greps the version to re-check a claim is
  sent to a version that is no longer installed — which quietly devalues the one practice that made
  those claims trustworthy. It also makes a genuine vendor-behaviour change hard to date.
- **Fix:** a sweep is its own chore PR, not a rider on a UI change. Two options, cheapest first:
  (a) stop naming the version where the claim is version-independent and say "verified against the
  installed `@clerk/nextjs`"; (b) for claims that really are version-specific, a small `skills:check`
  -style guard that greps `@clerk/nextjs@<x.y.z>` in `apps/web/**` and `docs/` (excluding
  `docs/changelog/` and `docs/plans/`, which are **dated history and are not rewritten**) and fails
  when it disagrees with `pnpm-lock.yaml`.
- **Deliberately not done here:** PR 0 renumbered only the files it already touches
  (`lib/clerk.ts`, `lib/clerk.test.ts`, `app/layout.tsx`, this file), each claim re-read against
  7.9.22 first. The rest are listed above rather than swept.

### Clerk's browser runtime is fetched from a CDN at a floating major, so nothing in CI sees it (found 2026-10-16, AUTH-1 1a)

- **Decided, and now checked weekly** _(maintainer, 2026-11-19: "Don't pin; check it periodically")_.
  Pinning rolled production back five releases and would end Clerk's automatic security fixes, so
  sign-in UI drift is **accepted**. `.github/workflows/signin-drift.yml` loads production `/sign-in`
  every week with the production CSP live (`apps/web/e2e/signin.drift.ts`): the card renders, the
  CSP refuses nothing beyond two known probes, Clerk's styles arrived, our 44px key still wins, one
  `<h1>`, no overflow at 360px, 44px controls and links bar two named Clerk links, axe A/AA. A red run opens one issue. Plan:
  [td-signin-drift-check.md](./plans/td-signin-drift-check.md). Clerk's bot-protection probe, which
  loads although every protection is off, is a known finding there; the sign-up consent step it may
  affect is a manual check owed before the first invite (`runbooks.md`). The supply-chain half below
  stands: the check sees the screen, not the code.
- **What & why:** `@clerk/nextjs` is pinned in `pnpm-lock.yaml`, but the code that actually
  renders the sign-in screen is **not in the lockfile at all**. `@clerk/shared`'s
  `clerkJSScriptUrl` / `clerkUIScriptUrl` build
  `https://<frontend-api-host>/npm/@clerk/clerk-js@<v>/dist/clerk.browser.js` and
  `.../@clerk/ui@<v>/dist/ui.browser.js`, and with no explicit version prop `versionSelector` resolves
  `<v>` to the **major** — `@clerk/clerk-js@6` and `@clerk/ui@1`. So the DOM, CSS, heading levels,
  focus rings and control heights of `/sign-in` can change **in production, between two identical
  deploys**, with no lockfile change, no PR and no CI run.
- **Impact:** two distinct holes, and they are not the same one.
  - **Supply chain:** `pnpm audit:check` is a CI gate (`.github/workflows/ci.yml`), and this is the one
    third-party code path in the app it cannot see. Named in the AUTH-1 plan § Design 6b item 7.
  - **A11y:** AGENTS.md requires ≥44px tap targets, focus-visible and a working 360px layout. For this
    screen those are **ours to specify and nobody's to verify**: CI has no Clerk keys, so
    `e2e/a11y.spec.ts` measures the dark fallback; `screenshot:ephemeral` injects no Clerk keys either;
    and the `a11y` Playwright project sets `bypassCSP`, so even with keys it would not be measuring the
    production policy. Not one a11y property of Clerk's card is pinned by anything in this repo.

    ✅ **Measured once, against the DEVELOPMENT instance, 2026-11-04** (`AUTH-1` 1d PR 0 — the lit
    panel `runbooks.md` had owed since 1a). Dated observations, not guards, because clerk-js floats:
    the Google button is **44.0px** so `elements`' `min-h-11` does land; Clerk's `<h1>` is in the DOM
    but `display:none`, so the a11y tree holds exactly one; there is no horizontal overflow at 360px;
    `:focus-visible` applies a real 3px ring. Two defects were found and fixed in that PR — the card
    rendered a fixed `width: 400px` against the page's 352px column (**48px of overhang** at 1280px),
    and the chrome this app briefly removed is now left alone (see below).
    ⚠️ **One failure stands, and it is the vendor's:** Clerk's "Secured by Clerk" attribution link is
    **48×14px**, under this repo's 44px bar _and_ WCAG 2.2 SC 2.5.8 (24×24). `elements` exposes no key
    for it and hiding Clerk branding is a paid-plan feature, so it is un-met in one named place rather
    than silently un-met. `lib/clerk.ts`'s `SIGN_IN_APPEARANCE` now pins what we _do_ control.
    🔴 **This app does NOT restyle the card, and that is a decision** _(maintainer, 2026-11-05)_. A
    first pass stripped its shadow, fill and padding and matched its button to the app's own. It
    worked — and the thing that actually makes the card read as foreign is the **"Secured by Clerk"**
    mark, whose removal is a **paid-tier** feature. Styling around a mark that stays buys a
    half-integrated component that every CDN build can break, for no gain. The PAGE is sized to the
    card instead (`page.tsx`'s `max-w-[432px]` against its 400px), and `SIGN_IN_APPEARANCE` is pinned
    to an exact set of four a11y keys so a cosmetic one added later has to argue for itself.
    **Reconsider only if the branding is ever paid for.**
    **Re-verify on the next `@clerk/nextjs` bump** — these numbers are a dated reading of a CDN build.
- **Why it was accepted:** the plan specifies Clerk's **prebuilt** component, the alternative
  (`useSignIn` + `signIn.authenticateWithRedirect`, our own markup) is a real option at this version but
  a different design decision, and 1a ships dark so nothing renders yet. Pinning `clerkJSVersion`
  explicitly would narrow the drift, but the props that do it are `__internal_`-prefixed at this
  version, which is its own debt.
- **The mitigations that DID ship in 1a**, so this entry is not "we shrugged": `appearance.elements`
  uses **class-name strings** (never a `CSSObject`, which the nonce'd `style-src` would drop silently),
  `cssLayerName: 'clerk'` with `@layer clerk` declared first in `globals.css` so Tailwind's utilities
  win the cascade, `min-h-11` on the Google button, and `app/pages-need-a-session.test.ts` pinning the exact
  set of `'use server'` modules `@clerk/nextjs` ships so a bump that adds one turns CI red.
- **Proposed fix:** (a) a **full three-lens UX panel on the lit screen** against the development
  instance, with captures at 360/390/820/1280 and a keyboard pass, before 1d retires the gate — it is a
  box on [runbooks.md](./runbooks.md)'s AUTH-1 checklist; (b) treat every `@clerk/nextjs` bump as its
  own reviewed PR, per [SECURITY.md](../.github/SECURITY.md)'s `claude-code-action` rule; (c) revisit
  the headless `useSignIn` option if the vendor DOM fights the a11y bar.
- **Severity:** medium (high for the a11y half once sign-in is live). **Payoff trigger:** configuring
  the Clerk development instance — i.e. before chunk 1c.

### The `movements` catalog verdict is restated in ~12 places, and TEN-2 has to retract every one (found 2026-10-09, TEN-1 1d review)

- **What & why:** TEN-1 1d's finding — `movements` has no `household_id`, so free-text catalog rows
  cross households and a refused write still commits one — was written out at length in a dozen
  places. The 1d review already had to correct the same overstatement (the indexes "built
  `CONCURRENTLY`") in several of them at once.
- ✅ **Mostly paid off by TEN-2a (2026-10-09), in the shape proposed below.** The statement now lives
  in **two** homes — `docs/plan.md`'s `TEN-2` row and `docs/privacy/data-inventory.md` §4 — and
  everything else carries a **pointer** instead: `docs/architecture.md`, the three feature guides
  (`write-path.md` ×3, `strength-logging.md`, `programming.md`), `docs/status.md`, `docs/roadmap.md`,
  `apps/web/lib/dal/catalog.ts` (×2 — missed by the first sweep's grep, and one of them sits directly
  above `findOrCreateMovementId`), `apps/web/lib/dal/entries.ts`, `apps/web/lib/dal/scoped.test.ts`,
  `packages/db/src/writers/movement-catalog.ts`, `packages/db/src/writers/ownership.ts` and
  `packages/db/scripts/mutations/README.md`.
- 🔴 **"So TEN-2b and TEN-2c each edit two files, not twelve" did NOT hold — corrected at TEN-2b
  (2026-10-10).** TEN-2b edited roughly a dozen of them, and the reason is worth keeping: **a
  "pointer" that embeds the status clause is not a pointer.** Every one of the files above said
  _"nothing reads or writes it"_ or _"is dark"_ **and then** pointed at §4 — so when the column woke
  up, each sentence was independently false and had to be edited anyway. The shape that would have
  worked is a pointer carrying **no status at all** (_"see data-inventory.md §4"_, full stop). Charged
  to nobody; the lesson is for the next arc that tries this, and TEN-2c inherits the same cost.
- ✅ **Paid off at TEN-2c:** `docs/decisions/0006-household-addressing.md` carries a dated superseding
  note, and the present-tense "until TEN-2c" sites were swept — each replaced with a status-free
  pointer or the two-window statement, so `TEN-2c-1` and `TEN-2d` do not inherit the sweep.
  ⚠️ **The prediction above was wrong twice:** it said 2b and 2c would each edit two files; 2b edited
  a dozen and 2c about fifteen.
  `docs/milestones/beta-1.md` were paid off by TEN-2b instead of 2c**: `SECURITY.md`'s was an
  exception bullet under _"These rules are MANDATORY"_ telling the next agent an unscoped write to
  this table was permitted, which stopped being true in the PR that scoped it, and `beta-1.md`'s sat
  in the sentence recording the go/no-go. ⚠️ Two files must **never** be edited for this:
  `docs/plans/ten-1-household-scope.md` and `docs/changelog/2026-10-08-…`, both kept as-merged.
- **Lesson for the sweep itself:** a literal single-phrase `git grep` **cannot** police text Prettier
  reflows — the sentence wraps mid-phrase in three files. The gate that works is phrasing-tolerant:
  `git grep -nEi 'no (\*\*)?.?household_id.?( column)?|carries no .household_id.|column at all' -- . ':!docs/plans/' ':!docs/changelog'`
  then eyeball the residue (`README.md`, `docs/programs/daily-five-default.md` and
  `docs/specs/v1-22-…` are known false positives — they are about other columns).
- **Severity:** low (docs drift), and now three copies rather than twelve.

### The comment-stripping `code()` test helper has TWO copies left, outside `apps/web` (found 2026-10-09, TEN-1 1d review; narrowed 2026-10-22, AUTH-1 1b-bis, and 2026-11-19) — ✅ CLOSED 2026-12-11

> **Closed (#1033).** `packages/shared/src/test-support/comments.ts`'s `stripComments` is the one
> copy. It parses the file rather than pattern-matching it, so a `//` or `/*` inside a string is
> kept. `apps/web/test/source-scan.ts`, `source-graph.ts`, `packages/db/src/scope.test.ts` and
> `db:verify`'s copy and erasure lock pins all read it. `packages/db` and `apps/web` import it by
> relative path, as `no-age-fields.test.ts` already imported `source-graph.ts`; `packages/shared`
> still publishes no test-support entry.

- **What & why:** the same "comments out, strings kept" `code(file)` helper was defined separately in
  **five** places. `AUTH-1` 1b-bis extracted it to **`apps/web/test/source-scan.ts`** and converted the
  three copies it touched — `apps/web/app/pages-need-a-session.test.ts`,
  `apps/web/app/tenancy-is-not-cached.test.ts` and `apps/web/lib/dal/scoped.test.ts`.
- **What is left, and why each is still standing:**
  - `apps/web/lib/household-synthetic-is-dark.test.ts` imports the shared helper since 2026-11-19, so
    every copy inside `apps/web` is gone.
  - `packages/shared/src/test-support/source-graph.ts` exports its own `code` (the same two
    regexes), lifted there from `quantity-text.test.ts` by #531 for the shared package's graph guards.
  - `packages/db/src/scope.test.ts` — ⚠️ **not a straight conversion**: it is in another package and
    cannot import `apps/web/test/`. `packages/shared` is private and already has `src/test-support/`,
    so that is the natural single home, but `packages/shared` publishes only `"."`, so the other two
    packages would need a relative import or a new subpath export. **Decide that when it is next
    touched**, not here.
  - `apps/web/app/design/tokens/token-sets.test.ts` carries the same block-comment regex inline, which
    is a near-miss rather than a copy.
- **Impact:** these are the structural guards. A fix to the stripping (a `//` inside a string, a
  template literal) lands in one copy and not the others, so two guards can disagree about what is
  code. **Narrowed from five to two, one per package outside `apps/web`, plus the app's shared one.**
- **Proposed fix:** make `packages/shared/src/test-support/source-graph.ts`'s `code` the one copy,
  with `apps/web/test/source-scan.ts` and `packages/db/src/scope.test.ts` importing it, once a subpath
  export (or a sanctioned relative import) for test support is agreed.
- **Severity:** low.

### `profiles.birthdate` holds nothing and has no owner (added 2026-10-07, PRIV-1)

> **Owned by `ID-1` since 2026-11-07, and held until after Beta 1.** `ID-1`'s keep-open item 5 in
> [plan.md](./plan.md) takes the column: an ADR, then one age policy, then any first write. The
> maintainer decided on 2026-11-17 that no birthday is collected in Beta 0 or Beta 1 and that `ID-1`
> revisits it after Beta 1. Until then the column stays, since dropping it now would decide that
> question for `ID-1`. **Trigger:** `ID-1`'s revisit after Beta 1. The text below is the original
> record; its "no owner" predates that decision.

- **What & why:** `profiles.birthdate` has **no writer, no reader, no UI and no seed value** anywhere
  outside the migration that created it. A personal-data column about a minor that collects nothing is
  pure liability: the app never asks for a date of birth, but the public schema says it could, and the
  privacy notice has to account for it ([data-inventory.md](./privacy/data-inventory.md) §2).
  Data minimisation says drop it.
- **Not the same as its two neighbours**, which is why this entry names only one column:
  `profiles.pin_hash` is **reserved and owned** — `PROF-1`, under
  [ADR 0006](./decisions/0006-household-addressing.md) — so dropping it would contradict an accepted
  decision. `profiles.avatar` has no writer **but does have a live read path** (it is in the profile
  DTO and rendered by `profile-tile.tsx`), so it is a watch item rather than debt: a column already
  being read acquires a writer quietly, and what it would then hold is a picture of a child. The
  inventory's re-review triggers cover that case.
- **Why it is debt and not a quick fix:** dropping a column is a **contract migration** under
  expand→contract, and `docs/spec.md` §2 deliberately reserved it. So this is a **product decision
  against the spec**, not just a migration — the spec changes first, or the column stays and the notice
  keeps explaining it.
- **Severity:** low. It holds nothing today; the cost is the explaining.

### Copies of "announce in a status region, then move focus" (added 2026-10-02, V1-24 3a-ii) — ✅ CLOSED 2026-11-20

> **Closed as overtaken (FAM-1 day-page a11y, 2026-11-20; board).** The last two copies,
> `editable-set.tsx` and the `StrengthForm` island, were deleted with the old strength form (#725,
> 12f), so no copy is left to share and a `useAnnounceAndFocus` hook would have no consumer. The
> sweep found one silent region instead: `routine-editor.tsx`'s "Routine saved." mounted with its
> text. It is now an `Announcer`, mounted empty, with a `messageKey` per save. The text below is the
> original record.

- **What & why:** `saved-announcer.tsx` (deleted at V1-24 3b-life-a), `bodyweight-amend.tsx`, `editable-set.tsx` and the
  `StrengthForm` island each render an `sr-only` `role="status"` line and move focus by id or ref in
  an effect. What TRIGGERS each is deliberately different (B5: an island announces its own save,
  never a value diff), but the presentational half is copied.
- **Impact:** low; each copy is tested. A fix to one (e.g. clearing on open) has to be made four times.
- **Proposed fix:** PR 2 (check-ins) extracts the shared amend primitive (parent Decision 16); give
  it a small `useAnnounceAndFocus` hook and move all four onto it.
  ✅ **Half of the destination exists as of `PROF-1` a-r (2026-11-07): `apps/web/components/ui/announcer.tsx`.**
  It owns the REGION — the `role="status"` element and the mounted-while-empty rule — and deliberately
  **not** the trigger: the four copies differ in _what_ announces, and that difference is load-bearing
  (a value→value change, such as paging to a logged day, must not announce). The transition half is
  already single-sourced for action results, in `use-on-action-success.ts`.
  ⚠️ **The count is still four.** a-r is the component's first consumer and converted none of them, so
  this entry stays open; what changed is that there is now somewhere to move them to. a-1 and PROF-1 b
  are the next consumers.
  ✅ **Down to three (V1-24 3b-bw, 2026-11-16).** `bodyweight-amend.tsx`'s own region is gone: the
  bodyweight row reports to `single-value-live.tsx`, which renders `Announcer` once (with a
  `messageKey`, so a repeated message re-announces) and owns a single-use focus claim.
  ✅ **Down to two (V1-24 3b-life-a, 2026-11-16).** The Life row reports to the same island, and
  `saved-announcer.tsx` is deleted (it had no other consumer), leaving `editable-set.tsx` and the
  `StrengthForm` island.
  ⚠️ **"Announce the same sentence again" now has two idioms**: `Announcer`'s `messageKey` (3b-bw) and
  `components/day/day-screen.tsx` appending U+00A0 (FAM-1 13). The day screen is lane C's; it moves onto
  `messageKey` when that lane next touches it.
  ✅ **The day screen moved (FAM-1 12c, 2026-11-17)**: each announcement is a new `messageKey`, and
  `day-screen.test.tsx` proves a repeat is a new node with the same text. ⚠️ **One copy is left:**
  `components/day/program-order-dialog.tsx` appends U+00A0 too (13d). Its region is `Sheet`'s `status`
  prop (`components/ui/sheet.tsx`), which has no key, so moving it means adding one there. Lane C's,
  at 15c, which wires that dialog.
  ✅ **Closed (FAM-1 15c PR 1, 2026-11-20)**: `Sheet` takes `statusKey`, passed to its region as
  `messageKey`, and the dialog's status is `{ text, n }`. No U+00A0 idiom is left.
- **Severity:** low.

### An image under `apps/web/public/` auto-skips the e2e smoke (demonstrated 2026-10-01, #208)

> ✅ **Closed by DX-18 PR 2:** `changed-scopes.mjs` treats an image as inert only under `docs/` or
> `.github/`, so an image under `apps/web/` runs the smoke and the build
> (`changed-scopes.test.sh` → "an image under apps/web/ is app content"). The entry is kept for its
> history.

- **What & why:** `.github/workflows/ci.yml`'s e2e auto-skip treats any
  `\.(png|jpe?g|gif|svg|webp|ico)$` file as provably inert. That was right while images were only PR
  comment attachments. It stops being right the moment an image is **served content**.
- **Demonstrated, not theorized:** #208 added `apps/web/public/brand/mat-plan-mark.{svg,png}` and the
  job logged `e2e smoke skipped (docs/tooling-only change — 5 file(s), all inert); job still reports
success.` Harmless there — nothing referenced the files yet.
- **Impact:** medium, and **latent until OSS-2 §B**, which puts an image on the public landing page.
  After that, a PR that swaps only the hero PNG changes what every unauthenticated visitor sees and
  skips the smoke entirely.
- **Proposed fix:** exclude `apps/web/public/` from the inert allowlist (keep `.screenshots/` and
  `docs/` images inert). Scheduled in OSS-2 §B ([plan](./plans/oss-2-public-landing.md)).
- **Severity:** medium. **Payoff trigger:** OSS-2 §B, or any earlier PR that renders a `public/` asset.

### Test-time path overrides are ad-hoc, so gates quietly go vacuous (audit, 2026-09-24)

- **What & why:** there is **no consistent way to force a code path for a test**, so each one invents
  its own — and when a path cannot be reached, the test tends to **skip or pass vacuously rather than
  fail**. Three live instances, all found the same week:
  - **The scaffold a11y check self-skipped 4 days in 7.** It ran only when the seeded program had
    movements _today_ (Mon/Wed/Fri), so GAP-3 PR 4a shipped without it ever running. Worse, the skip
    conflated "not a programmed day" with "the button regressed" — a real regression on a Monday would
    have gone green. Fixed in #141 by **shifting the Playwright context timezone** to reach an adjacent
    programmed day, which works only because every unprogrammed day happens to be adjacent to a
    programmed one and a tz can move a date by exactly ±1. It is a workaround, and it is the _good_
    case, because at least it is deterministic.
  - **`expectTapTargets` skips invisible controls** (`a11y.spec.ts`), so anything behind a disclosure
    passes without being measured. A collapsed UI can be entirely broken and green.
  - **`INTERACTIVE` excludes `<a>`**, so any control built from `<Link>` is measured by nothing —
    which is exactly what V1-15's day arrows and week strip are.
- **Impact:** high, and **silent** — the failure mode is a green check that proves nothing, which is
  strictly worse than no check, because it is trusted. This is the same class as the five CI gates
  AGENTS.md claimed for months that did not exist.
- ✅ **One instance CLOSED 2026-09-29:** `packages/**` was covered by no test runner at all — `pnpm test`
  is `pnpm --filter web test`, so a test beside shared or db code shipped green **without executing**.
  `apps/web/vitest.config.ts` now includes `../../packages/*/src/**/*.test.ts`. Two lines, and it was
  safe precisely because there were zero such tests to break. The other instances below stand.
- **The audit:** walk every gate and ask **"can this go vacuous, and would anyone notice?"** Then give
  the app **one deliberate seam for test-time path selection** instead of per-test cleverness — a
  seeded fixture that covers every weekday, an explicit day override (V1-15's `?d=` is the first real
  one), and a rule that a gate **fails rather than skips** when its precondition is unmet.
- **Payoff trigger:** V1-15, which lands `?d=` — the first honest override and the natural moment to
  do the sweep. Any new `test.skip()` on a precondition should be treated as a finding until then.

### Several files have outgrown their shape; shared values are re-derived per call site (audit, 2026-09-24)

- ⚠️ **Re-measured 2026-11-07: `verify.ts` is now 7,213 lines, 26 commits in six weeks** — it more
  than doubled under this entry. **`DX-12` was planned and PANELLED against it and is DEFERRED, with
  the reasons in [its plan](./plans/dx-12-verify-suites.md)'s review-response log.** Read that before
  attempting the split: five lenses found that the `✓` output diff **cannot see a dropped assertion**
  (the script is fail-fast, so a deleted assert changes zero bytes), that mutation patch `02` patches
  `verify.ts` itself so "13/13 unchanged" is unachievable, that `B_SCOPE` is minted ~3,700 lines in
  and so cannot move to a bootstrap, and that **three** guards hard-code this path, not one. 🔴 It
  also found the split would **not** unlock parallel lanes — `docs/milestones/crud-1-fix-it-yourself.md`'s
  2026-10-23 gate run already concluded _"gate 1 fails for every pair, on the guide alone"_. The
  trigger below still stands; the next attempt starts from that log, not from scratch.
- **What & why:** growth has concentrated rather than spread, and the big files are where reuse gets
  missed. `packages/db/scripts/verify.ts` was **~3,000 lines** of sequential proofs with assertion
  helpers (`expectRejectedBy`, `columnsOf`, `assertCheckCoversConst`) that had to be _rediscovered_
  mid-edit; `apps/web/app/p/[profileId]/page.tsx` is ~390 lines doing profile resolve, day derivation,
  five reads and the whole render; `strength-form.tsx` is ~660. Concrete symptoms already paid for:
  - **A bidirectional reference-table parity loop was open-coded twice** before `assertRefTableMatches`
    was extracted (GAP-3 PR 3).
  - **`unitsOfDimension` and `UNIT_LABELS` sat unused** while a plan proposed hand-writing both
    (caught by a panel, GAP-3 PR 4a).
  - **`resolveDeclaredDay` was about to be duplicated** as a second near-identical day resolver in a
    different directory (caught by a panel, V1-15).
  - **"Untouched card" is computed in THREE places** from the same fields; PR 4a had to extend all
    three, and missing one silently deletes an athlete's logged set.
- **Impact:** medium, compounding. Nothing is broken; the cost is paid per change, as research time
  and as near-miss duplication that only a panel catches. The **feature guides** (#140) treat the
  symptom — they tell you the map — but the map is large because the files are.
- **The audit:** for each file over ~300 lines, ask what would split cleanly along a seam that already
  exists (the day-view vs the forms; the proof groups in `verify.ts`), and sweep `packages/shared` for
  exports with **zero callers** — each is either a missing reuse or a deletion.
- **Explicitly NOT a rewrite.** Split only where a change is already coming, so the move rides a PR
  that has to touch the file anyway. A refactor-for-its-own-sake PR at ~4h/wk is the wrong trade, and
  a big mechanical diff is the hardest kind to review.
- **Payoff trigger:** the next PR that touches one of the named files. V1-15 touches `page.tsx`.

### A labeled set can't be edited, and a duration isn't structurally queryable (GAP-1 P0-2)

- **What & why:** GAP-1 P0-2 made `entry_sets.weight_label` writable, so a set can finally record `BW`,
  `band`, `30in` or `30s` instead of the lie of `weight: 0`. Two knowingly-accepted consequences:
  - **A labeled set has no inline edit.** `isEditableSet` excludes it (an edited `weight_num` would be
    masked at the read seam, since `formatSetLine` prefers the label) and `updateStrengthSetById` refuses
    it in SQL. So a mistyped `BW` can only be fixed by deleting the entry — which needs **V1-9b**
    (delete/clear-day), not yet built. Mitigated by the chips: the common labels are one tap, not typed.
  - **A duration lives in `weight_label` as `30s`, not in `entry_sets.seconds`.** That column stays
    unwritten. It reproduces the CSV exactly (the contract puts duration in the `load` column), but the
    value is text, so nothing can sum time-under-tension.
- **Impact:** low. Labels are a minority of sets, and the chips make the common ones un-typoable.
- **Proposed fix:** V1-9b closes the edit gap. `seconds` gets written when something queries duration
  structurally — **V1-16 progress charts is the promotion trigger**; at that point a timed set writes
  both `seconds` and the label (the two columns are deliberately not mutually exclusive — see below).
- **Severity:** low (accepted; both have named triggers).

### `weight_num` and `weight_label` are deliberately NOT mutually exclusive (GAP-1 P0-2)

- **What & why:** no CHECK enforces "exactly one of". That is a decision, not an oversight. Several real
  loads carry a recoverable number inside a text form — `123 (50ft)`, `30 (2x 15 DB)`, `BW+8 (vest)`. A
  later slice should store **both** (`weight_num = 123` _and_ the label) so volume charts aren't blind to
  them, and the read seam already prefers the label while the edit guard already refuses any labeled set,
  so coexistence is pre-defended.
- **Impact:** none today — the writer emits exactly one. The cost is that a future reader must not assume
  exclusivity.
- **Proposed fix:** implement numeric-prefix extraction when V1-16 needs the volume. **Do not add a
  mutual-exclusion CHECK** — it would be a breaking migration and would foreclose the above.
- **Severity:** informational.

### `/api/sync` must land rate-limited (the mutating actions are since `AUTH-1` 1c-3b, the zip export since 2026-11-19)

- **What & why (V1-14a):** V1-14a rate-limits only the **access gate**. The **seven** mutating Server
  Actions in `app/p/[profileId]/actions.ts` — **and the zip export route, so a full training-history
  download is unthrottled too** (both counted by PRIV-1, 2026-10-07; this entry said "six" and omitted
  the export until then) — are deliberately unlimited, because there is nothing meaningful to
  key a limit on yet. Their only identifier is `profileId`, read from `formData.get('profileId')` —
  caller-supplied and unauthenticated. An attacker rotates a fresh UUID per request for a fresh bucket;
  worse, real ids are non-enumerable UUIDv7 (SECURITY.md's anti-IDOR design), so an attacker cannot land
  in a real bucket even by accident. Such a limit would constrain **only the household**, while adding a
  Redis round-trip to every tap on the gym floor (an INP cost against the ADR-0001 budget).
- 🔴 **Half paid at `AUTH-1` 1c-3b (2026-11-01).** The seven mutating Server Actions are now limited
  on the Clerk principal (`checkMutationLimit`, 120 / 5 min), placed after the session check and
  **before** the zod parse, so an unauthenticated flood costs zero Redis and zero DB work.
- ✅ **The export half paid 2026-11-19** (the FAM-1 export follow-up,
  [plan](./plans/fam-1-export-owner-only.md) PR A): `checkExportLimit`, 30 / 10 min on its own
  `mat-plan:export` key, checked after the route's session and profile checks. ⚠️ **This row used to
  say "deferred to `1c-4` PR 4".** No such PR existed: 1c-4 shipped without touching the route, and
  the export stayed unlimited until this follow-up.
- **Impact:** low today. Reaching these actions takes a Clerk session with a household membership,
  re-checked inside each action (the gate cookie this line also named went at `1d`). The app is a single household on an unlisted URL. Since
  2026-11-19 the export is limited too, so nothing is left on the surfaces this entry counts (the
  mutations and the export). Page reads and the two program Route Handlers (`how-to`, and `items`, about 220 KB before compression) were never in it. Annoying, not dangerous, and visible in the log.
- **Proposed fix:** ✅ **the mutations half shipped at `AUTH-1` 1c-3b**, keyed by Clerk user id through
  **`checkMutationLimit`** — a second instance of the same fail-open seam, with its own
  `mat-plan:mutate` prefix, not `checkRateLimit` itself — exactly as AGENTS.md's rate-limit line ("auth + mutations +
  `/api/sync`") presumes. ⏳ **What is left:** `/api/sync`, which should
  land limited from day one — the batch flush is the genuine amplification endpoint.
- **Severity:** low, and nothing on today's surfaces. What remains is `/api/sync`, which is not a
  surface yet; the seam and its contract already exist.

### Sentry ships without source maps, so stack frames are minified (V1-14a)

- **What & why:** `next.config.ts` sets `sourcemaps.disable: true`. Uploading source maps would make a
  production build depend on an auth token and an upload call. The original second reason, the
  `@sentry/cli` postinstall's ~20MB binary, no longer applies: the uploader now ships as the pure-JS
  `sentry` package with no install script, so its `allowBuilds` entry was removed (2026-12-04).
- **Impact:** Sentry stack traces point at bundled/minified frames. Diagnosis is slower, not impossible;
  server frames retain function names reasonably well.
- **Proposed fix:** flip `sourcemaps.disable` and add `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/
  `SENTRY_PROJECT` — worth doing the first time a real incident is hard to read, not before.
- **Severity:** low (a legibility cost on a 3-user app).

### Local/CI parity gaps (measured 2026-09-24; e2e gap closed 2026-09-23)

- **What & why:** following the [CI gate audit](#) below, every check was actually run locally and timed.
  **`pnpm verify` now covers the fast set in ~25s** (`format:check` · `lint` · `typecheck` · `test` ·
  `db:verify` · `audit:check`), and **`pnpm e2e:local` now runs the Playwright smoke** (the gap that
  actually mattered — see below). Two gaps remain, both by choice:

  | Gap                                 | Cost to close | Notes                                                                                                                                                                                       |
  | ----------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | **`next build` is not in `verify`** | Zero          | Deliberate: it is the slowest step and CI runs it. Run `pnpm build` manually when touching anything build-shaped. (`e2e:local` builds it as a side effect, so a smoke run covers this too.) |
  | **gitleaks / forward-only guard**   | n/a           | gitleaks is installable locally (and is, here); the forward-only guard is inherently a diff-against-base check and has no meaningful local form.                                            |

- **CLOSED — the Playwright smoke now runs locally (`pnpm e2e:local`).** `playwright.config.ts`'s
  `webServer` builds and starts the app but provisions **no database**; it inherits `DATABASE_URL`
  (→ `.env.local` → live Neon), which is why the smoke was CI-only. `apps/web/scripts/e2e-local.ts`
  supplies the missing piece the same way CI does — boot a **Dockerless** `embedded-postgres` (the
  existing `scripts/embedded-pg.ts` helper, already behind `dev-local` and `screenshot:ephemeral`),
  migrate + seed it with the `packages/db` scripts, then run `playwright test` with that DB, a local
  gate code and a free port injected — and deletes the cluster on exit. **This supersedes the
  long-standing "e2e needs real Postgres, can't run locally" assumption** (true before the embedded-pg
  work, #43/#46). Residual, accepted: it is a **throwaway** Postgres 18 cluster, not CI's `postgres:17`
  service container, and the run costs minutes (it builds the prod app), so it stays out of `verify`.
- **Impact:** low — the remaining two gaps are a deliberate speed trade and a check with no local form.
- **Severity:** low.

### Squawk lints new migrations only, so the findings in the old ones are listed here (recorded 2026-11-20)

- **What & why:** Squawk (GAP-3 PR 1b) lints **added migrations only**. Linting every file is not viable as a gate: Squawk has **no
  baseline or suppression file**, so a gate over the findings below would be red on arrival. The
  forward-only guard makes those files immutable, so nothing in them can change; the findings are
  history, not a backlog, and each is accounted for below.
- **Every finding on `main`, with its reason** (2026-11-20, Squawk 2.66.0, 33 files). Lines are
  1-based, the statement's first line. Reproduce:
  `npx --yes squawk-cli@2.66.0 -c .squawk.toml packages/db/migrations/*.sql` reports all 47.

  **The 20 under the repo's config** (all in 0001–0009, written before Squawk was wired):

  | Where                                                                  | Rule(s)                                                         | Why it was safe                                                                                                                                                                                                                                                   |
  | ---------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | 0001:131 (`profiles.household_id` FK)                                  | `constraint-missing-not-valid`, `adding-foreign-key-constraint` | The column was added in the same file and every row was NULL, which an FK does not check; a handful of profiles.                                                                                                                                                  |
  | 0002:21–24 (four FKs on `entries`' new columns)                        | both rules, ×4                                                  | Same: new, all-NULL columns, and `entries` held only v0 seed and dev rows (0002's header records this).                                                                                                                                                           |
  | 0005:37 (`entries.superset_id` FK)                                     | both rules                                                      | Same: a new, all-NULL column.                                                                                                                                                                                                                                     |
  | 0001:159, 0002:80, 0003:22, 0005:46, 0005:48 (NOT VALID then VALIDATE) | `constraint-missing-not-valid` (same-transaction form)          | Each file's comment says why every row already conformed (a backfill just ran, or the column was all NULL), on tables holding a handful of v0 rows. One transaction means NOT VALID bought nothing; that finding is why AGENTS.md now splits the pair across PRs. |
  | 0008:13 (`prescriptions_day_role_check`)                               | `constraint-missing-not-valid`                                  | The table was still empty (0008's header).                                                                                                                                                                                                                        |
  | 0009:27 (`sessions_day_role_check`)                                    | `constraint-missing-not-valid`                                  | The column was created in the statement above, so every row was NULL and passes; 0009's own comment.                                                                                                                                                              |
  | 0003:16 (`entries.kind` DROP NOT NULL)                                 | `ban-drop-not-null`                                             | A deliberate expand step: no column or data is removed, so it was safe to race the concurrent deploy (0003's header).                                                                                                                                             |

  **The 27 under `require-concurrent-index-creation`**, excluded in `.squawk.toml` until
  2026-11-20 because `CONCURRENTLY` cannot run inside drizzle's single migration transaction. Every one is on a table
  that already existed; Squawk does not flag an index on a table the same file creates. A plain
  `CREATE INDEX` holds a `SHARE` lock, blocking writes but not reads, for the build, which on this
  app's row counts is milliseconds:
  0001:132 · 0002:25–28 · 0005:38–39 · 0010:47 (`units`, a reference table) · 0012:50 · 0015:96, 102
  · 0020:58 · 0021:86–90 · 0023:81 · 0024:60–65 · 0025:85–86 · 0026:49. From 0012 on, each file
  says why in a comment above the index; 0001, 0002 (header), 0005 and 0010 predate that habit.
  0027–0032 have none.

- **Impact:** low. Nothing in these files can change, so the list stays true; a Squawk version
  bump may add findings to it, and the bump's PR re-runs the command above.
- **Closed part:** a new migration's non-concurrent index on an existing table now fails Squawk
  unless it carries `-- squawk-ignore require-concurrent-index-creation` with its reason
  (`.squawk.toml`, maintainer 2026-11-20). The runner that would apply a `CONCURRENTLY` file outside
  the transaction is still unbuilt; it is worth building only when a table is large enough for the
  lock to matter.
- **Severity:** low.

### The Neon-branch migration apply is the last unwired CI gate (audit 2026-09-23)

- **What & why:** the DB-safety reviewer on GAP-3's panel checked the plan's claim that _"Squawk hard-fails
  a `DROP COLUMN` alongside app code"_ and found **no Squawk in CI at all**. Auditing the rest of
  [AGENTS.md](../AGENTS.md)'s required-checks list against `.github/workflows/` turned up **five** gates the
  rules claimed and the workflows never had. Four have since been wired; **one is left**:

  | Gate AGENTS.md claims                                           | Reality                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
  | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | format · lint · typecheck · test · build · gitleaks · e2e       | ✅ present (`format:check` and `pnpm build` are the prettier/next-build steps — easy to miss by name)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
  | DB **drift guard** + `db:verify`                                | ✅ present                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
  | **Forward-only guard** (blocks `M` on `packages/db/migrations`) | ✅ wired — `ci.yml` `quality`, PRs only (#134)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
  | **Squawk** migration lint                                       | ✅ wired — `ci.yml` `quality`, added migrations only (#135)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
  | **`pnpm audit`** (fail high/critical)                           | ✅ **wired — SEC-5** ([plan](./plans/sec-5-verify-in-ci.md)): `pnpm audit:check` runs in `ci.yml`'s `quality` job on **every PR and every push to `main`**, after the install, and its self-test runs before it. The rule is stated once, in [SECURITY.md](../.github/SECURITY.md) → Supply chain. It was local-only for the two weeks after this audit, and in that window **four** advisories reached `main` with CI green — `next` RCE (GHSA-vcvr-r3jv-pc5j, #182), `source-map-js` DoS (GHSA-68fv-2mgg-jv7q, #222), `fast-uri` + a critical `proxy-addr` (#227), `sharp` → librsvg (GHSA-wq5f-xc86-pv6w, #235) — **every one found by accident** during unrelated work, never by a gate. The gap was the gate, not the advisories |
  | **CodeQL**                                                      | ✅ wired — `codeql.yml`, on PRs into `main` too, **advisory** (see below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
  | **Neon-branch apply** on PRs                                    | ✅ **shape half wired** — `ci.yml` `migrate-upgrade` (plan PR 1): the base's migrations and fixture seed, then the PR's migrations and production's seed on top, on CI's own Postgres; advisory. ❌ **timed half still absent**: nothing applies a migration to production's real rows before `migrate.yml` does (plan PR 2)                                                                                                                                                                                                                                                                                                                                                                                                          |

- **What CodeQL being "wired" does and does not mean.** `codeql.yml` runs `javascript-typescript` over the
  whole workspace on **every pull request into `main`** (Dependabot's skipped), **push to `main`, weekly
  (Mon 06:17 UTC), and `workflow_dispatch`** ([plan](./plans/td-codeql-on-pull-requests.md)). On a PR it is
  **advisory**: not a required check, and not a safety gate. A red result is graded by what it reports
  ([review-pr](../.claude/skills/review-pr/SKILL.md)), and a green one means only that no new default-suite
  alert over the repository's threshold sits on a line the PR changed. It is part (a) of the Beta 1
  tech-debt item "CodeQL never runs on a pull request, e2e and the mutation proof are not required
  checks…"; part (b), `e2e` and `mutations-total` as required checks, is the maintainer's ruleset change,
  and part (c), an e2e set for two devices, forced colours and 200% text, waits for the day page's Beta 1
  screens. The repo is public, so code scanning needs no licence. One live caveat:
  - **No `pnpm install` before extraction**, so cross-package `@mat-plan/*` imports are not resolved and
    dataflow does not reach across workspace boundaries. Deliberate: it keeps a minute and a lockfile-drift
    failure mode out of a weekly job, for reach a 3-user app does not need. Revisit if a finding is ever
    obviously truncated at a package seam.
- **Impact of the remaining gap:** a migration's first real execution is still **on production**. The
  drift guard, `db:verify` (PGlite), forward-only and Squawk all run pre-merge, so the shapes that were
  genuinely dangerous are now caught; what is missing is the prod-shaped rehearsal — a migration that is
  valid SQL, passes Squawk, and still fails against real data/row counts would not surface until merge.
- **Why it went unnoticed:** the rules were written as the intended end state and never re-verified.
  `db:verify` and the drift guard _are_ real and genuinely good, which makes the DB section read as
  covered at a glance. The lesson generalizes: **do not cite a gate without opening `.github/workflows/`.**
- ⚠️ **Re-scope the proposed fix before building it (OPS-1, 2026-10-07).** It branches from `main`,
  i.e. **production** — which with a second family would clone their data into a database CI can
  reach, the exact shape [OPS-1](./plans/ops-1-preview-isolation.md) rejected for previews. When this
  is built it must branch the **`mat-plan-preview`** project or use an anonymized snapshot. The
  rehearsal value (real row counts) is partly lost that way, which is a trade to make deliberately.
- **Plan (merged 2026-12-12):** [td-neon-branch-rehearsal.md](./plans/td-neon-branch-rehearsal.md)
  re-scopes the fix below in two halves: an upgrade apply in CI (the base's migrations and seeded
  fixtures, then the PR's migrations on top; no credential) and a guarded, timed rehearsal on a child
  branch of production that the maintainer runs for data-shaped migrations. **PR 1, the upgrade
  apply, is wired** (`migrate-upgrade`, with a self-test that proves it goes red on a NOT NULL over
  existing rows); PR 2, the timed rehearsal, is open, so this entry stays open.
- **Proposed fix (the original, superseded by the plan above):** a PR job that cuts a Neon branch from `main` and applies the migration against it
  (the one gate AGENTS.md → "Local hooks vs CI merge-gates" still lists as NOT wired). Needs a Neon API token in repo secrets and a
  create/delete branch step — the reason it has been deferred is credentials plus per-PR cost, not
  difficulty. Trigger: the first migration whose risk is **data-shaped** (a backfill over real row counts)
  rather than shape-shaped — GAP-3's backfill step is the candidate.
- **Severity:** medium — the highest-value DB gates now exist; this is the remaining one, and it is the one
  that costs money and a token rather than a workflow step.

<a id="coach-routine-editor-no-real-authz-and-two-accepted-write-semantics-v1-18-pr-2"></a>

### The routine editor: a second open editor overwrites a save

> **Accepted and documented, 2026-12-07 (maintainer).** Until 2026-12-06 this entry was "Coach routine
> editor: no real authz, and two accepted write semantics (V1-18 PR 2)"; the old anchor above still
> resolves. The checks and their evidence: [td-routine-editor-authz.md](./plans/td-routine-editor-authz.md).

- **Who may edit (closed):** any member of the household may edit any athlete's routine there, by
  design. Editing a routine sits under "records and corrects" in the household's one rule
  ([CRUD-1 spec → "Who may do what in a household"](./specs/crud-1-fix-it-yourself.md)). A signed-in
  non-member, and another household's athlete by id, get the same refusal since `AUTH-1` 1c-4.
  Members are adults by who is admitted, not by a check; that changes when an invite can admit
  someone else (`INVITE-1`, G2). A child on an adult's signed-in phone is that adult to the server and
  can save: accepted (profile tiles are a UX switch, not a security boundary).
- **The two-tab overwrite (accepted):** the write is an unconditional `SET routine_config = …`, and it
  does not bump `updated_at`. Since FAM-1 12f PR 5 a save changes one thing, whether Wrestling
  practice is in the routine, so two open editors saving opposite values leave the later one. If the
  later save took practice off (a stale tab wins), that athlete's logged practice is hidden from the
  day page until practice is put back, and the earlier saver was told "Routine saved." Nothing is deleted; it stays in the export. `ACT-1` is owed: a save never
  silently replaces a concurrent one, and a replay of the same save is success.
- **The default-freeze (accepted):** a routine whose column is `NULL` follows the default; the first
  save stores it, even an unchanged one, so later default changes stop reaching that athlete.
  Invisible with one listed item. `ACT-1` decides whether activities have a default at all.
- **The old sharp edges:** removing `strength` is closed in the editor (it no longer lists it, FAM-1
  12f PR 5); the action still accepts an order without it, from a member. The unrecoverable order after Remove and re-add is moot with one listed item.
- **Reopens when** the editor lists a second activity, or a link to it comes back
  (`apps/web/e2e/athletes.spec.ts` fails on a day-page link; other screens are a review item).
- **Severity:** low (reached by URL only; `ACT-1` replaces the editor).

### `embedded-postgres` downloads a Postgres binary on every install, incl. CI that never uses it

- **What & why (PR #43; extended by chore/local-dev-db):** the ephemeral-DB screenshot flow
  (`apps/web/scripts/screenshot-ephemeral.ts`) and now the default local-dev launcher
  (`apps/web/scripts/dev-local.ts` — `pnpm dev`) both use `embedded-postgres` (a **dev** dependency) so
  neither a screenshot nor local play touches live Neon. Its platform package
  (`@embedded-postgres/<os>-<arch>`) fetches a real Postgres binary in a `postinstall` (allow-listed in
  `pnpm-workspace.yaml`). Pinned to a **beta** (`18.4.0-beta.17`). (Two consumers now — the tool is no
  longer manual-only, which slightly raises the value of keeping the binary available, but the CI
  install-cost concern below is unchanged: CI still never runs either flow.)
- **Impact:** every `pnpm install` — including the CI `quality` and `e2e` jobs, which provision
  Postgres via a **service container** and never invoke this tool — pays the binary download. Wasted
  install time/bandwidth for a manual-only, developer-facing utility. Low correctness risk.
- **Proposed fix:** make the binary fetch **on-demand / optional** rather than install-time — e.g.
  gate the `postinstall` off a CI env flag, move `embedded-postgres` behind an optional-dependency or
  a `pnpm install --filter` boundary the screenshot script triggers itself, or lazy-install on first
  `screenshot:ephemeral` run. Also **drop the beta pin** once a stable `embedded-postgres` releases.
- **Severity:** low (works today; purely an install-cost optimization).

## EntryDTO is a wide denormalized row-DTO (per-kind split deferred)

- **What:** `EntryDTO` (`apps/web/lib/dal/entries.ts`) has grown ~13 nullable fields across V1-4/5/6a/8-3
  (metric ×4, activity ×2, session ×3, superset ×2). Most are NULL for any given row kind (a bodyweight row
  carries no session/superset fields, etc.). Each V1-8-3 slice added its pair additively — the established,
  scope-disciplined pattern, but the denormalization now visibly compounds.
- **Impact:** low — correctness is fine (nullable + read at the right seam); it's a legibility/shape smell.
  The grouped `SessionItem`/`SessionRow` already re-hoist session/superset identity to the item level while
  members still carry the columns (mirrors 3a).
- **Proposed fix:** a per-kind discriminated DTO (`BodyweightDTO | StrengthDTO | CheckinDTO | …`) once the
  read surfaces stabilize (post-V1-8), so each row carries only its own fields. Deferred — not worth churning
  the last V1-8 slice.
- **Severity:** low.

## Set-edit LWW uses server-`now()`, not the client-supplied timestamp (V1-9)

- **What:** the day page's Change (FAM-1 11c-i, `amendRow` → `updateEntrySetRows` in
  `writers/session-rows.ts`: the set, its quantities and the entry) advances `updated_at` to the DB
  `now()` on each edit. The AGENTS.md schema convention mandates last-writer-wins on the
  **client-supplied** `updated_at`/`version` (`setWhere incoming >= stored`) so offline clock-skew
  resolves correctly. The V1-9 set edit that first did this is deleted (LEGACY-1); 11c-ii's revive
  does the same (`logRow` in `writers/day/log-row.ts`: the entry it brings
  back and the set it soft-deletes); v1.5 sync must find all of them.
- **Impact:** none today: every write is online (no offline outbox until v1.5), so `now()` is always
  `> created_at`. Two devices can still edit one set, and an edit from the one showing older numbers is
  not saved (`seenValues` in `amendRow`; [plan](./plans/td-stale-change.md)).
- **Proposed fix:** at **v1.5** (offline + TanStack Query + the sync outbox), take the client `updated_at`
  in the row-amend schema, thread it into the writer, and add `.where(incoming >= stored)` to the UPDATE
  (the same LWW guard the sync path applies to every mutable row). A write judged by that timestamp
  carries no `seenValues` ([ADR 0010](./decisions/0010-api-transports.md) → Delta 2026-12-30).
- **Severity:** low (deferred with the rest of the offline/LWW work).

## `profiles.routine_config` is JSONB — a knowing exception to the typed-columns rule (V1-18)

- **What & why (V1-18 PR 1a):** the per-kid routine (ordered activity keys) is stored as a nullable JSONB
  blob (`routineConfigSchema` in `@mat-plan/shared`) instead of a `routine_items` table. Deliberate: the
  first slice only _renders_ the ordered list (`order.map` over the existing forms, PR 1b) — nothing
  queries/joins/filters INTO it, key validity is enforced on read (`resolveRoutine`, drop-unknowns), and
  `null → the default routine` ships dark with no backfill. AGENTS.md "JSONB only for opaque sync/device
  metadata; values stay in fixed typed columns" — routine config is borderline structured, accepted for the
  first slice per the V1-18 design→eng investigation (docs/plans/v1-18-*).
- **Impact:** low now (single-household, hand-seeded, read-only render). Grows if V1-10 needs to schedule /
  join / query routine rows.
- **Promotion trigger (explicit):** promote to a `routine_items` table (bigint identity PK, UUIDv7
  public_id, `profile_id` FK + covering index, `position` ordinal + partial-unique per profile,
  `activity_key` text, `conditional` → a real typed column, the per-kid check-in allowlist as rows) the
  **first time V1-10 needs to query INTO the routine** — generate rows from a program schedule, JOIN routine
  to sessions/day, or filter by conditional/day. Expand→backfill(from JSONB)→contract; keep the default as
  the seed. Until then JSONB + zod-on-read stays.
- **Severity:** low.

## Three dev-only advisories, two with no fix available (2026-10-06)

- **What & why:** a sweep cleared 11 of 13 `pnpm audit` findings — `fast-uri` (the only one `audit --prod`
  saw, reached through `@sentry/nextjs > @sentry/webpack-plugin > … > ajv`), plus a **critical**
  `proxy-addr` and 8 highs, all dev-only. Nine moved by lockfile bump alone; `ip-address` needed an
  in-range `overrides` pin. **Two resist**, and a **third arrived later the same day:**
  - **`braces@3.0.3` (high, GHSA-vfj7-8cjw-p6xm)** — stack-exhaustion DoS on a crafted brace pattern, via
    `eslint-config-next > @next/eslint-plugin-next > fast-glob > micromatch`. ⚠️ **The advisory names
    `>=3.0.4` as patched and that version does not exist** — `braces`' latest release is 3.0.3, and pinning
    it makes the whole install unresolvable. There is nothing to upgrade to; this one waits on upstream.
  - **`esbuild@0.18.20` (moderate, GHSA-67mh-4wv8-2f99)** — the dev-server CORS issue, pinned by the
    **deprecated** `@esbuild-kit/esm-loader` inside `drizzle-kit@0.31.11`. Forcing esbuild across that
    range inside a deprecated loader is how `drizzle-kit` breaks; the fix is a `drizzle-kit` bump that
    drops `@esbuild-kit/*`, not a grandchild pin.
  - **`@modelcontextprotocol/sdk@1.30.0` (high, GHSA-6qxp-vccf-f47h)** — new on 2026-10-06, so the full
    tree now holds **three** findings, not two. An OAuth client can send credentials to an authorization
    server the MCP server chose; reached only through `shadcn`, a devDependency since 2026-10-03. Unlike
    the other two **this one has a published fix**: the advisory names `>=1.31.0`, 1.32.1 is out, and
    `shadcn`'s own range is `^1.26.0`, so a lockfile bump clears it. **Not done here** — SEC-5 is a
    docs-and-CI change and a lockfile bump is its own PR.
- **Impact:** low. All three are devDependencies — `pnpm audit --prod` is clean, which is also why the
  SEC-5 gate scopes itself to `--prod`: gating the full tree at `high` would wedge `main` on `braces`
  with no edit that unwedges it. `braces` is reached only by ESLint's own globbing over this repo's
  files, the esbuild advisory needs `esbuild serve`, which `drizzle-kit` never starts, and the MCP SDK
  is only ever run by the `shadcn` CLI.
- **Promotion trigger:** re-run `pnpm audit` when `braces` publishes >=3.0.4 or `drizzle-kit` drops
  `@esbuild-kit/*`; both then clear with a lockfile bump and the `ip-address` override can go too. The
  MCP SDK needs only the bump.
- **Severity:** low — but note this was found by a local `pnpm verify` during unrelated work, which is the
  same accident that found all four advisories behind **SEC-5**. The gap was the gate, not the
  advisories — and SEC-5 closed it for the `--prod` tree. The full tree is still audited by nobody
  automatically; **SEC-5b** is the row for that.
