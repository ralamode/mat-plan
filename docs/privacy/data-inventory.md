# Data inventory — the evidence behind the privacy notice

**[notice.md](./notice.md) is the document people read. This file is why it is true.**

Every factual claim in the notice traces to a row here, and every row here traces to code. Derived by
walking `packages/db/src/schema.ts` and the third-party call sites — **not from memory**, which is the
only way a notice about minors' health data is worth anything.

> **Derived at `38f62de`, 2026-10-07** (PRIV-1, [plan](../plans/priv-1-privacy-review.md)).
> 🔴 **§1a, §2, §4, §6 re-read 2026-12-27 for `copyStarter`** (chunk 2w PR 2w10), the first writer of
> `program_blocks.starter_slug`. It writes one fixed program, The Daily Five, into a household as its
> own, with nobody on it; the only value from a person's device is the program's `client_id`. **No page
> passes the action until 2w11.** Nothing reads the slug back to a person (§4) and no export has it
> (§6). ✅ **The notice says so since 2026-12-29**: a ready-made program can be copied in, and the app keeps
> which program is that copy.
> 🔴 **§1a, §4, §8 re-read 2026-12-30 for the join and the decline** (`JOIN-1` PR 2): two writes that use
> an invite or end it, with no screen or action calling either and nothing yet able to make an invite. An unused
> invite is due at the purge 7 days after it expires, not 30, and its address is never printed. A join stores the
> 13+ statement's version and time with the membership, as setup does. **Notice unchanged** until PR 6, whose list
> has what it owes.
> 🔴 **§1a, §2, §6, §8 re-read 2026-12-30 for migration `0040`** (`JOIN-1` PR 1): an invite's own id and which
> adult sent it, two columns on `admissions` that nothing writes yet. Re-review trigger 3 says what their
> first writer owes. **Notice unchanged:** it stays true while no invite can be made.
> 🔴 **§7, §8 and the notice re-read 2026-12-30 for removing an adult from a group** (`MEMBER-1` PR 1).
> Nothing is stored yet. The ledger may hold a `member` entry once PR 2 ships, and the mailbox the
> emails about a removal; the notice has a row for the first and a phrase for the second _(the
> maintainer approved both)_. ⏳ **Owed by `MEMBER-1` PR 4:** the entry's list of cancelled requests.
> 🔴 **§7 re-read 2026-12-23 for the sign-in return path** (`JOIN-1`, #1190). Sent to sign in from
> Settings, a person's sign-in address now names `/settings`, which Clerk's sign-in screen reads. A
> route name from a fixed list, never an id; nothing new is stored. **Notice unchanged:** its Clerk
> row and "No tracking" paragraph say what Clerk holds and sees, and neither says Clerk is not told
> where a signed-out person was headed.
> 🔴 **§8 re-read 2026-12-23: a restore reads the deletion ledger in place** (`PRIV-3`). The runbook
> had the operator export the whole ledger to a file for the restore; no export is made any more.
> This replaces what the notes below say of the export. No restore has run yet (the runbook's Drill
> log is empty). **A household's unrun "clear the name" answer stands again if it is put back**
> _(maintainer, 2026-12-23)_: its entry is then kept, not deleted with the household's own. The notice
> is unchanged: it never described the export. ⏳ **Owed by `OPS-3` PR 5 (the drill record):** its
> sentence that a "clear the name" record is deleted with the group's own must say that it is kept if
> the group is put back. No group is put back before that drill passes.
> 🔴 **Notice re-read 2026-12-23 for the setup screen going live** (chunk 2w PR 2w3). The adult types
> the household's name (§1a, §3), which no screen shows (§4), the export omits (§6) and an erasure
> removes (§8). `/p` is the first route that reads Clerk's user record (§7). A refused setup's
> outcome word can now reach Sentry from a screen, and the notice says so. It also takes "is not
> open yet" out of the notice, as 13+ PR 5's note below says.
> 🔴 **§8 re-read 2026-12-23 against the restore as built** (`OPS-3` PR 4b, #1008; `PRIV-3`). Nothing
> new is stored: three rows said less than the runbook does. The ledger file a restore reads is a
> copy of the whole ledger, every household's entries and their requester addresses, not one
> entry; a child of the held branch, cut for a remedy, also has compute attached and holds every
> household; and the household entry's field list now names the request and apply dates, the
> grain, the held branch's name, expiry and deletion date, the waitlist and invitation clearing,
> and the fresh start's export outcome, as runbooks.md → "The deletion ledger" lists them. The
> notice is unchanged: its record sentence already says "the dates" and "whether you took a
> full copy", and none of the added fields is a name or an address; the ledger export is the
> operator's own working copy, sent nowhere and deleted at the sitting's end, and the remedy child
> keeps its parent's expiry, so the notice's 7-day limit on copies still holds. The notice rewrite
> owed when the drill passes (`OPS-3` PR 5) names the sitting's working copies.
> 🔴 **Notice re-read 2026-12-23 for the setup screen's 13+ tick** (13+ PR 5, `a13t`;
> [plan](../plans/beta1-a13t-setup-tick.md)). The two columns `0037` added have their first writer:
> `setupHousehold`, through `insertHouseholdMember`, stores the version the adult ticked and the
> database's time on the owner's membership (§1a, §8). The request carries the version id, never the
> text, and a setup with no tick makes nothing. The two by-hand corrections write NULL, and say so in
> their call. **§4 re-read: still no reader**; `audience-statement-is-dark.test.ts` now allows the one
> writer, inside that function's body only, and lets only operator scripts bind without a tick. §6 is
> unchanged. A setup refused for an old version is not reported to Sentry, so §7's words are
> unchanged. **No route mounted setup when this was written** (`/p` does since 2w3, above), so no row carried a statement from a person; the PR that
> mounts it (chunk 2w's integration) takes "is not open yet" out of the notice. Owed by 13+ PR 5b:
> `create-household`'s refusal.
> 🔴 **Notice re-read 2026-12-18 for deleting a household that has adult athletes** (`PRIV-3`;
> maintainer 2026-12-17, `process/household-erasure-tells-adults`). Nothing new is stored in the database or the ledger. On
> day 0 the operator lists the household's adult profiles and asks the owner who asked whose each is
> and which athlete shown as 13–17 has turned 18. **The request's mail thread holds that exchange**:
> profile links, and sign-in addresses or "no sign-in" in answer, no name asked for; it is deleted with
> the thread (§7's Gmail row). Each adult athlete who is not an owner gets the other owners' message
> at their sign-in account's address, may object, and may ask for a full copy of their own record,
> which goes only to them: the asking owner's copy leaves it out, and the notice says so. A
> request where someone cannot be told, or it is not clear who must be, stops for the maintainer, so
> the asking owner's address is kept, with no date limit, until the maintainer decides (§8). ⚠️ Whose
> profile each is rests on the asking owner's word, as for one athlete's erasure, and so does who has
> turned 18. Also: the settings screen is "Group settings"
> (§4), an archived athlete still exports while a hidden one (`deleted_at`) does not, and an athlete
> erasure's household is read from the confirming owner's sign-in (§8).
> 🔴 **Notice re-read 2026-12-18 for where the 13+ statement is kept** (13+ PR 3, `a13m`, migration
> `0037`; [plan](../plans/beta1-audience-13-plus-statement.md)). Two nullable columns on
> `household_members`, `audience_statement_version` and `audience_statement_at`, with no writer
> until 13+ PR 5 (✅ written since 2026-12-23) and no reader at all (§1a, §2, §8; `apps/web/lib/audience-statement-is-dark.test.ts`
> holds both). A removed member's hidden row keeps them until the household is erased (§5); the
> household's erasure deletes the row, so `HOUSEHOLD_GRAPH` is unchanged. A restore copies no
> membership, so an owner bound back by hand after a restore has none on record: the notice now
> names that case and drops "before the app can do that itself". The zip carries no statement; the
> full copy on request carries an adult's own, never another adult's (§6). Re-review trigger 3 lists
> what PR 5, the first writer, owes.
> 🔴 **Notice re-read 2026-12-17 for erasing an adult athlete's profile** (`PRIV-3`; maintainer
> 2026-12-17: #1120 answer 3, #1123 round 1, the adult-profile notice and the cancelled-request mail rule). Nothing
> new is stored. An owner's request about an athlete 18 or older now also tells that adult on day 0,
> at their sign-in account's address, and the adult may object (§7's Gmail row gains that message).
> An adult's own request is confirmed at their sign-in address, replacing "the address they first
> wrote from", and the full copy goes only there (§8's athlete ledger, "how it was confirmed"); an
> owner erasing their own adult profile is such a request. An adult with no sign-in account in the
> household, whoever asks, goes to the maintainer before day 0. A request that is cancelled,
> objected to and then withdrawn, or lapses has its mail deleted at once, at the cancel, the
> withdrawal or the lapse, the emailed full copy included, whether or not its ledger entry goes then
> (§7's Gmail row, §8). ⚠️ Which sign-in account is the adult's rests on an owner's word, on either
> kind of request, and on an adult's own request nothing checks it: nothing in the database links a
> profile to a person.
> 🔴 **Notice re-read 2026-12-17 for the 13+ direction** (13+ PR 2; maintainer 2026-12-16, 13+
> decided items 1–3, 5, 7, 11 and 12; 2026-12-17, erasure-40 and the co-parent gap). `notice.md` now
> says mat-plan is for people 13 and older, with accounts for adults only: a new "Who it is for";
> "Children" becomes "Athletes aged 13–17"; `kind` reads as 13–17 or 18 or older (§1a). It carries
> the five additions the entry below owed: other owners told on day 0 and able to object (for a
> household, and for an owner's request about one athlete aged 13–17, with a profile link, never a
> name: #1120 item 4, maintainer 2026-12-17); the 7-day
> lapse of an unanswered re-confirmation; the requester's address, with its retention (§8's ledger
> row: about 14 days); the ledger bullet's address; and the mailbox's apply-day deletion (§7's Gmail
> row). Every form, consent-thread and signer line goes, from the notice and from
> `docs/beta/tester-guide.md`. **§7 and §8:** the Drive processor row and the signed-form retention
> row are removed. No form is collected, and the maintainer states none was ever stored. ✅ **The
> search found none stored:** _"Searched Drive and my mailbox on 2026-12-17: no signed consent form
> stored"_ _(maintainer, 2026-12-17)_. ✅ **No profile under 13** (asked because `kid` rows were written when
> the value meant "a child" with no floor, and the notice now says mat-plan is for people 13 or older):
> _"As of 2026-12-17, no profile in production is under 13."_ _(maintainer, 2026-12-17)_ A
> statement, not a read of the database: nothing stores an age to read. **§8 gains a row** for an adult's 13+ statement, 🚧 not stored yet
> (13+ PR 3 adds where it lives, PR 5 writes it; ✅ PR 3 added it on 2026-12-18, migration `0037`; ✅ PR 5 writes it since 2026-12-23). The notice already lists it, with the two kinds
> of adult who have none on record. ⚠️ **A promise the runbooks do not route yet:** the notice says
> an athlete found to be under 13 is erased and the owners told, but "Erase one athlete" takes a
> request only from an owner or from the adult; 13+ PR 6 decides whether the path needs an "under
> 13" reason. Until then such a case goes to the maintainer, and the notice says only what is
> decided: the athlete is erased without waiting for a request, and the owners are told.
> ⚠️ **True only while an order of work holds:** "Who it is for" said nobody can set up or join a
> household in the app until the tick is on the setup screen. ✅ **Setup's half is met** (2026-12-23,
> 13+ PR 5): the screen, the schema and the writer all require the tick, and the first route that mounts
> setup (`/p`, chunk 2w's integration, 2026-12-23) carries it, so the notice no longer says setting up
> is not open.
> **The join half still holds:** joining is not built, and the PR that builds it ships its own tick. A
> restored household's owner, bound back by hand, is a third kind of adult with no statement; 13+
> PR 3's shape decides whether the restore carries it. ✅ **It does not** (2026-12-18, 13+ PR 3's D5):
> the notice names the case. **Owed by 13+ PR 4 (screen copy):** the
> notice's household and owner wording (✅ done 2026-12-21); `docs/beta/tester-guide.md`'s "a child, or yourself" and
> "Child or Adult"; and `onboarding-copy.ts`'s privacy lines, whose docblock cites the notice's old
> "Children" section. **Notice re-read 2026-12-21:** wording
> only. The notice's "group" is this file's household, and its "admin" is the role `owner`; nothing
> stored, received or kept changed.
> `runbooks.md`'s ⛔ hold on outside households' requests (Delete a household → Precondition 1),
> which waited on this notice, is lifted.
> 🔴 **§7 / §8 re-read 2026-12-17: a deletion or restore is confirmed by the owner who asked, at
> their sign-in address** ([plan](../plans/priv-3-admin-confirms-deletion.md); maintainer 2026-12-16,
> 13+ decided items 6 and 7; 2026-12-17, `process/deletion-confirmation`). No consent form is
> collected, and the maintainer states none was ever stored (2026-12-16): a statement, not a read of
> Drive or the mailbox. So no runbook step verifies on, re-signs or deletes a form; the "consent
> withdrawal" procedure is retired, since a withdrawal is now an owner's deletion request. **§8, the
> ledger:** a household entry's channel is now **the requester's address**, the owner's sign-in
> address that confirmed the request. It is kept from the request until the held restore branch is
> deleted (the 7-day pause plus 7 days: about 14 days as a rule, longer only while a request waits on
> its own re-confirmation), then removed from the entry with the date recorded, and written nowhere
> else but the restore sitting's ledger export. The signer mark becomes the requester mark (`asked: yes`), and `Requester:` is `owner` or
> `maintainer`. A restore goes only to the owner who asked, and the re-signed form drops out of it.
> **Athlete and item entries now hold no address**, only how the request was confirmed. **§7:** the
> household's mail, which already goes "when they leave", is now deleted on the apply day of every
> deletion (not only a withdrawal's), and the confirmation thread at the close-out. ⚠️ **Weaker, stated
> plainly:** until `DEL-1`'s in-app request, anyone who can read the owner's mailbox passes the check.
> And a second adult no longer hears of every deletion by default: the signer's thread reached one,
> and the owner who asks now confirms their own request; every other live owner is told on day 0 at
> their own sign-in address and may object, which pauses the request (erasure-40 (a)). ✅ **Done by the 13+ notice PR** (the entry above), the dated search included (2026-12-17): `notice.md`'s form, consent-thread and
> signer lines (≈123-126, 207-208, 256, 351, 427-431, 443-446, 455-459, 484) and the tester guide's; and
> five additions: other owners are told of a deletion on day 0 and may object; an unanswered
> re-confirmation lapses after 7 days; the requester's address and its retention line; the ledger bullet (≈453-461:
> it now holds an email address), and the mailbox lines (≈127-128: a deletion's mail goes on its
> apply day). The notice PR also deletes the Drive and form rows here, which now say no form is
> held, ✅ confirmed by the maintainer's search of Drive and the mailbox on 2026-12-17.
> 🔴 **§8 / §9 re-read 2026-12-16 for `PRIV-3` 3c-ii's follow-ups** (#1076's answers, maintainer
> 2026-12-15): a removal held by another household's row (`held: maintainer`) is never cleared by us,
> in the program case and the hand item case too, and a "wait" on it now lasts 30 days: asked again
> after 7 days, then once more after the wait, and no answer within 30 days of either question counts
> as keep and the entry is deleted (the `refused: asked again` timing; the entry stays
> `held: maintainer`). What a second "wait" does is not settled yet. §8's ledger retention says so. §9 residuals 5 and 6 no longer say
> the fresh start's restore branch holds the household's rows: it was deleted before 2026-12-15. Nothing
> new is stored, received or sent; the notice's held-removal sentences gain the "wait" bound.
> 🔴 **§7 / §8 re-read 2026-12-14: the waitlist is closed.** The maintainer moved the production
> instance's access mode from `Waitlist` back to `Invite-only` (`restricted`) on purpose; the weekly
> sign-in drift check saw Clerk's "Join waitlist" link gone between 2026-12-11 and 2026-12-12.
> **§7**: the sign-in screen offers **no way to join**, so no new waitlist entry arrives from it; the
> category the 2026-11-05 entry below added holds the entries made before the close. ⏳ **Not observed:**
> whether Clerk's hosted page (`accounts.mat-plan.dev/waitlist`) still accepts an address under
> `Invite-only`; it was not loaded. Until it is, the notice says only what was seen. **§8**: the
> waitlist row's rule still applies to the pre-close entries, so they are due to be removed within one
> 30-day cycle (by hand). ⏳ **Not read:** that Clerk kept them and that the dashboard's Waitlist page is
> reachable under `Invite-only`, which removal on request depends on. The 2026-11-05 owed decision
> on mounting `<Waitlist />` on this app's origin lapses with the mode. ⚠️ **Unchanged:** a refused
> stranger still passes Google's consent screen first, so Clerk is given their email, name, picture
> and Google account identifier; whether Clerk retains a record of that refusal is still the ⏳ under 1d's entry below. The notice's 14 December section,
> its Clerk row and its retention row say this; `SIGN_IN_COPY` drops its waitlist line.
> 🔴 **§1a / §2 / §6 re-read 2026-12-16 for `BETA1-G1` chunk 1 (c)** ([plan](../plans/beta1-g1-chunk-1-migrations.md) → § (c)):
> migration `0036` adds the `workout_moves` table: a workout an athlete was due to do, moved to
> another day, with an optional reason (rest, competition, travel, family, other) and **the household
> member who moved it (`moved_by`): the first record of who did what**. A move home or a later move
> marks the earlier rows rather than overwriting them, so the table also keeps where a workout sat
> before. **Nothing writes it yet** (chunk 2w's move writer will), so every column is in §2. Since chunk
> 2w 2w5 (2026-12-25) the day page and a program's page read it, never `moved_by` (§4). It joins `HOUSEHOLD_GRAPH` and `ATHLETE_GRAPH`, so both
> erasures remove it. A removed member is only hidden (a soft delete), so their moves keep naming them until
> the household is erased (`ON DELETE SET NULL` fires only on a hard delete, which only H's erasure makes, after
> H's moves are gone); erasing a
> household is refused first (pre-flight (j)) while another household's move names one of its members.
> Not exported (§6; spec K6: a schedule fact, not a logged value). notice.md: no change while the table
> holds nothing. Both of its sentences that deny recording who did what, and the onboarding notice's line, are owed
> by the first writer of `moved_by` or `reason` (re-review triggers, below).
> 🔴 **§1a / §2 / §4 / §5 / §6 / §8 re-read 2026-12-28 for `BETA1-G1` chunk 2w 2w6** ([plan](../plans/beta1-g1-chunk-2w-writers.md) → § 2w6),
> discharging trigger 3's `workout_moves` line: `moveWorkout` is the first writer of a move and its optional
> reason (a fixed list, no free text). 🔴 **It never stores who moved it:** `moved_by` stays NULL on every
> path and no login reaches the writer _(maintainer, 2026-12-28: nothing shows or reads it, so holding it is
> not justified)_. The column stays, empty (§2); mutation 1161 turns `db:verify` red if `moveWorkout`
> fills it, and the first writer that does owes §1a, §2, §4, §5, §6, §8 and the notice (re-review triggers, below). So no move
> records a member, and removing a member changes no move. The reason is shown
> to every member on the two days of the move and on the program's page. **Kept:** an active or superseded
> move until its workout, program, athlete or household is erased; a move home drops the reason from the
> whole chain at once, and the bare rows are deleted at that athlete's next schedule write once 48 hours
> have passed. **Export (§6):** still none, as the spec has it; the full copy on request holds the moves,
> which name no member. **`OPS-3`:** moves are still not restored; they are to be, with `moved_by` NULL, in a PR
> of its own. **notice.md and the setup screen's summary:** their words on a move and its
> reason landed first, in #1344. That nobody is recorded as making a move is
> covered by the notice's general line ("the app does not record who did what").
> 🔴 **§1a re-read 2026-12-28 for `BETA1-G1` chunk 1 (f)** ([plan](../plans/beta1-g1-chunk-1-migrations.md) → § (f)):
> `0039` adds a CHECK and dates the remaining rows from `active_from`, a date already held; no new
> column, fact, reader, processor, log, export or retention; notice.md: no change.
> 🔴 **§1a / §4 re-read 2026-12-27 for `BETA1-G1` chunk 2w 2w4** ([plan](../plans/beta1-g1-chunk-2w-writers.md) → § 2w4):
> Put on now writes `effective_from` on each of the seven weekday rows it stores: the start day, the
> same date the assignment's `active_from` already holds. The day page and the tick read a weekday only
> on the days its row is in effect, and the program page reads the weekdays back for the athletes on
> it (same household, same readers). Every assignment still holds all seven rows, so the table is not
> yet an athlete's own weekly schedule; the re-read below still waits for the first writer of fewer
> than seven rows (Change days, 2w9). No new column or fact (the date repeats `active_from`), reader outside the household, processor,
> log, export or retention. notice.md: no change.
> 🔴 **§1a / §2 / §6 re-read 2026-12-12 for `BETA1-G1` chunk 1 (b)** ([plan](../plans/beta1-g1-chunk-1-migrations.md) → § (b)):
> migration `0035` adds four nullable columns to `program_assignment_weekdays`: `effective_from` and
> `effective_to`, the first and last day a weekday of a program is due (both inclusive), and
> `opened_by_change_id` and `closed_by_change_id`, the id a Change days request sent, stamped on the
> rows it opened or closed: a device-minted UUIDv7, so it carries a clock reading of when the change was
> sent, though nothing reads that time or any order from it (an idempotency key). The
> backfill copies each row's assignment `active_from` into `effective_from`, so that column holds a
> date `program_assignments` already holds, and nothing new. `effective_to` and the two stamps **hold
> nothing yet** (§2, re-review trigger 3). The table becomes an athlete's own weekly schedule with its
> history (which days, from when to when) at chunk 2w's dated Put on or Change days, whichever first
> stores fewer than seven weekday rows for an assignment:
> the re-read its §1a row has owed since FAM-1 5. Same table, household, readers and deletion (a
> column of a row both erasures already remove). Not exported (§6). notice.md: no change while the
> new columns hold no new fact. No processor, reader or retention changed.
> 🔴 **§1a / §2 / §6 / §7 / §8 re-read 2026-12-11 for `BETA1-G1` chunk 1 (d)** ([plan](../plans/beta1-g1-chunk-1-migrations.md) → § (d)):
> migration `0034` adds the `admissions` table, **the database's first email column**: an invited
> adult's address, held so that it can set up a household at its first sign-in, cleared by the write
> that uses it, and otherwise purged by hand at a weekly run once 30 days have passed since it expires. **Nothing writes or reads it
> yet** (chunk 2w's admit correction and `setupHousehold` will), so §4 has no new reader; its columns
> are in §2 and re-review trigger 3. It joins `HOUSEHOLD_GRAPH` before `households`; an unused
> create admission names no household, so only the purge removes it, and `OPS-3`'s restore never copies one.
> Not exported (§6). §7 and §8 gain O4's lines that have no column: Clerk holding an invitee's email
> from the invitation, the signed consent form in Drive, the maintainer's mailbox, and the waitlist's
> retention (M7). notice.md gains "If you were invited", two processor rows and their retention.
> 🔴 **§5 / §8 re-read 2026-12-12 for `PRIV-3` 3c-ii** ([plan](../plans/priv-3-guarded-deletion.md) →
> R3c-3, R3c-6): one workout and one typed item are removed by `remove-workout` and `remove-item` when
> no one's data refers to them. Nothing new is stored in the database, read by the app or sent
> anywhere. §8: their ledger entry takes `remove-programs`' fields (the household's `public_id`, the
> target's, a workout's kept copies with their answers, a count of adult athletes told, the outcome,
> the target host); a refused one is kept as `refused: asked again` (30 days at most after asking
> again) or `held: maintainer`, where it was deleted at once before _(maintainer, 2026-12-10,
> `lane/erasure/3c-retention`)_. §5: the kept copies of a removed workout keep the source program's
> name, as a removed program's do. The notice's removal record says the same.
> 🔴 **§1a / §2 / §4 / §6 re-read 2026-12-22 for `BETA1-G1` chunk 2c**, the first copied number
> ([plan](../plans/beta1-g1-chunk-2-thin-slice.md) → § 2c): a ✓ whose reps are left empty takes an
> earlier set's reps and stores `reps_origin` = `copied` with that set's number in `reps_origin_set`,
> which leaves §2. Reps only: `origin_set` and `no_copy` still have no writer. **§4: the day page
> reads origins since chunk 2b** (this file did not say so then). The group's signed-in adults see
> them there, "as set 1" or "copied" under a set's reps; the same people already see the set itself,
> so no new reader. **§6: the export still leaves the four origin columns out**, decided again now
> that a screen shows one. The notice's Training line, its export paragraph and its dated entry say
> `copied`. Same tables, household and deletion; no processor or retention changed.
> 🔴 **§1a / §2 / §4 / §6 re-read 2026-12-12 for `BETA1-G1` chunk 2a**, the first writer of an origin
> ([plan](../plans/beta1-g1-chunk-2-thin-slice.md) → § 2a): the ✓ and Change now store `reps_origin` and
> `value_origin`, `typed` or `prescribed`, derived by the server from what was sent against the
> prescription (a client-sent origin is dropped by the write schema). Both leave §2; their `_set`
> columns and `no_copy` stay (no writer: the copy is 2c's, G1b's weights and mark). **§4: no new
> reader.** The writers read the columns back to keep an un-ticked set's origins, and no DTO, page or
> export carries them; 2b's day read is the first, and re-reads §4 then. Same tables, household and
> deletion. The notice's opening and Training line now say it, and §6 records the export decision
> (not exported). No processor or retention changed.
> 🔴 **§1a / §6 re-read 2026-12-09 for `BETA1-G1` chunk 1 (a)** ([plan](../plans/beta1-g1-chunk-1-migrations.md) → § (a)):
> migration `0033` adds five nullable columns to two §1a tables: `entry_sets.reps_origin` and
> `reps_origin_set`, `entry_set_quantities.value_origin`, `origin_set` and `no_copy`. Four say how each
> logged number was entered (typed, copied from an earlier set, the prescription, or last time);
> `no_copy` is a mark the server sets on a weight it judged far above its reference (§1a). **Nothing
> writes them yet**: every row holds NULL, and all five are in §2 and re-review trigger 3. Same tables,
> same household, same readers and the same deletion (a column of a row the erasure already removes).
> notice.md: no change while they hold nothing. **The first writer PR of an origin owes the notice
> line** (the server will then store a label it derived on every logged number) and decides the export
> (§6); the first writer of `no_copy` owes the same, separately. **Re-read 2026-12-10** (board,
> `lane/migrations/a-amended-at`, and migrations-3): `0033` also adds `entries.amended`, TRUE or NULL,
> whether a logged set was amended since its ✓ (spec § Delta 7). No time is kept: the replay reads only
> set-or-not. **Written since chunk 2w's 2w7 (2026-12-27):** Change (`amendRow`) sets it on the one set
> it changes, a new ✓ on that set after an un-tick or a cleared day clears it, and only a retried ✓ of the same set
> reads it. The notice's "Technical bits" already says the database keeps when a thing was last changed, which covers
> the fact that it was. No processor, reader or retention changed.
> 🔴 **§5 / §8 re-read 2026-12-04 for `PRIV-3` 2b-i** ([plan](../plans/priv-3-guarded-deletion.md) →
> "Refresh · PR 2b"): the standing `erase-household` entry is built, not used in production. Nothing
> new is stored, received or kept; its `PERSONAL` output goes to the existing deletion ledger. The
> ledger's fields, and a removed member's account outliving the erasure, are 2b-ii's edits.
> 🔴 **§5 / §8 re-read 2026-12-04 for `PRIV-3` 2b-ii**: the household runbook now runs the script, and
> `erasure-account-recheck` reads live memberships to decide each account (positions only, nothing
> stored). §5 says which sign-in accounts outlive a household's erasure; §8 names the ledger's new
> fields (the two marks, the re-checks' answers, the restore point, the outcome). Nothing new is
> received or sent anywhere. 🔴 **§8 re-read 2026-12-07 for `PRIV-3` CX2**: the ledger gains the
> apply's `production pin: yes` line and the checkout's commit (a fixed line and a commit id: nothing
> about a person); the script stores, receives and sends nothing new. §4 and §5: the runbook's (d) repoint, for another household's row on one of the
> erased household's movements, gives that household its own copy of the movement, or repoints to
> its own movement of the same `slug` when it has one. Of the copied columns only `slug` and `name`
> come from the household's typed text; `video_url` and `cues` stay NULL _(maintainer, 2026-12-05)_,
> and the rest hold fixed values. A prescription-only repoint can newly give the other household the
> name; the notice's "Movement names" says it may stay.
> 🔴 **§8 re-read 2026-12-07 for `PRIV-3` 3-ii**: "Erase one athlete" now runs the `erase-athlete`
> script. Its ledger entry gains what the script prints (grain, outcome, restore point, target host,
> the production pin line) and, by decision _(maintainer, 2026-12-05, erasure-9 Q2)_, the requesting
> household's `public_id` and the program list with each keep-or-remove answer (ids and answers
> only). An adult's own request never waits, and a copy or a typed item to remove never does
> _(maintainer, 2026-12-07)_: each is its own request, recorded when the household answers and run
> after the erasure. 🔴 **§8 re-read 2026-12-09 for `PRIV-3` 3b-ii**: a program's "remove" no longer
> waits either. `remove-programs` removes it right after the erasure, so the `waiting` entry is gone,
> and the removal's own entry (household `public_id`, program ids, each kept copy's id with its answer,
> outcome, target host) is kept to the erasure's restore window; a `refused: asked again` one until the
> household answers, at most 30 days _(maintainer, 2026-12-08, erasure-19)_; a `held: maintainer` one
> until the removal runs, asked again after 7 days. §8 says what it holds and
> how long. Nothing is received or sent anywhere new. The entry also records who asked (`owner` or `adult`), and its household id comes from the sign-in of
> the owner who confirmed the request. The athlete's name and id tail are printed to the
> operator to compare with the request and recorded nowhere. Nothing is received or sent anywhere new.
> 🔴 **§8 re-read 2026-12-10 for `OPS-3` PR 2** ([plan](../plans/ops-3-restore-drill.md) § 4): every
> ledger entry gains a `target:` line (its own id and a state: nothing new about a person), a
> household entry the consent-form signer's mark (which listed sign-in id is the signer's) and, only
> at a restore sitting, the reversal's dates and channel and the held branch's endpoint label. Every
> entry is now kept 7 days and 6 hours after its apply (an item or program-removal entry was kept 3
> days, or to the erasure's restore window), and no branch of production outlives 7 days from its
> data's point. Three new rows describe a restore sitting that no runner performs yet (`OPS-3` PR
> 4b): the held branch with compute, the ledger file a restore reads, the restore's in-memory copy.
> 🔴 **§8 re-read 2026-12-10 for `OPS-3` PR 2n**: notice.md now states §8's periods (7 days and 6
> hours after the apply, at every grain, the waiting, cancelled and put-back cases included, in
> "Deleting your data" and a retention-table row), the household entry's signer mark, sign-in
> outcomes and target state, the restore sitting's fields, who may ask for a household to be put
> back once the restore is built ([plan](../plans/ops-3-restore-drill.md) § 5), and that today a
> deletion cannot be undone. It also discloses the ordinary item removal's entry, which it had not
> named. No column, reader or processor changes. ⏳ **Owed by `OPS-3` PR 5 (the drill record):**
> the notice's "Today we cannot use it to put a household back" becomes the drilled date, and its
> 6-hour point-in-time figure (stated twice) is re-checked against Neon unknown (e), in the same PR,
> with the maintainer's sign-off.
> 🔴 **§8 re-read 2026-12-10 for the notice follow-ups (#1001):** the athlete entry above now names
> its full-copy field (delivered on a date, or declined), as the runbook records it, and notice.md's
> athlete record sentence names every field in the entry about a person (how the request was
> confirmed, the dates, the full copy, the outcome). notice.md also says the 3-day copy after an item
> removal cannot bring the item back, and that a removal that is part of an athlete's erasure, within
> 4 days of it, is held by the erasure's own copy (runbooks.md → "No second restore branch"). Nothing stored changes.
> 🔴 **§8 re-read 2026-12-11 for `PRIV-3` 3c's hold and `OPS-3` PR 4b** ([plan](../plans/priv-3-guarded-deletion.md)
> → R3c-5): a program removal's ledger entry that holds a kept copy's "clear the name" answer not yet
> run is kept until the name is cleared or the copy is removed, rather than deleted at 7 days and 6
> hours; this holds the answers recorded since 3b-ii (2026-12-10) until 3c's script exists
> _(maintainer, 2026-12-10)_, with no date limit before then _(maintainer, 2026-12-11)_. notice.md says so. The three restore-sitting rows are built (#1008), not
> drilled, and the restore's copy row lists what the runner prints. A household's entry now records
> who asked for the deletion (the signer, another owner or the maintainer; no name), which decides who
> may ask for it back: the signer, and only for a deletion the signer asked for _(maintainer,
> 2026-12-11)_. Nothing else new is stored, received or sent.
> 🔴 **§7 re-read 2026-12-04 for Sentry's build telemetry** (#909): `withSentryConfig` now sets
> `telemetry: false`, so the bundler plugin no longer reports each production build's configuration
> to sentry.io. Sentry receives less; that report never carried personal data. No new processor,
> column or reader. notice.md: no change.
> 🔴 **§7 re-read 2026-12-12 for the migrator's failure line**: a migration that fails on an
> existing row no longer prints that row into the public logs of `migrate.yml` (production) and
> `migrate-preview.yml` (the preview database), which run the same script. Before, the failure reached
> Node unhandled and was printed whole: Postgres's message and `detail` (`Failing row contains (…)`,
> `Key (…)=(…) is duplicated.`) inside drizzle's error. `db:migrate` now prints the SQLSTATE, plus the
> constraint and table only when the schema or a checked-in migration names them
> (`packages/db/scripts/migrate-failure.ts`). One production run has ever failed: the workflow's first,
> on 2026-07-20 (run 29768291103). Its log has expired and cannot be read; none has failed since.
> One preview run has failed (46492389793, 2026-11-30), in `db:seed`: `3D000`, the database did not
> exist; its log holds a query and the database's name, and no row.
> Tech-Debt rows: "db:seed prints a failed seed's error whole into the public migrate log" (it writes
> reference data only) and "The data inventory's GitHub row does not list the public Actions logs".
> GitHub receives less. No new column, processor, reader or retention. notice.md: no change.
> 🔴 **§7 re-read 2026-12-13 for Next.js's own telemetry** (#1062, merged 2026-12-12): `apps/web/next.config.ts`
> sets `NEXT_TELEMETRY_DISABLED`, so `next build` (on CI, on each Vercel deploy and on a developer's
> machine) and `next dev` no longer send Next.js's anonymous usage events to `telemetry.nextjs.org`: an
> install id, a hash of the repository's address, machine details and which features a build used
> (measured in #1062: 9 requests per build and 4 per dev session before, none after). They never carried
> a person's data, and neither this file nor the notice had named that collector. `next dev`'s upgrade
> check still sends the installed Next.js version to the npm registry; that is not usage telemetry, and
> whether to turn it off is a Tech-Debt row ("next dev sends the installed Next.js version to
> registry.npmjs.org …"). Vercel's company receives less. No new column, processor, reader or
> retention. notice.md: no change.
> 🔴 **§8 re-read 2026-12-13 for branches of production cut for a migration** (#1073's privacy review):
> §8 named only the restore branch held across a deletion. A migration or seed that rewrites, checks or
> deletes existing rows also has whole-database copies of production cut in Neon: a restore branch
> before it (no compute, at most 7 days), and a short-lived branch with compute to rehearse it, or to
> test an extension, on production's rows, deleted when that work ends (at most 7 days; both limits are
> kept by hand). A new §8 row says what each
> holds and for how long, and names the instances so far. Same processor, project and region; no new
> reader. The Neon-branch rehearsal plan's PR 2 makes the rehearsal a standing procedure and takes the
> row over. Where each branch is recorded is settled _(the maintainer, 2026-12-14; board rule
> `lane/migrations/restore-branch-record`)_: a branch of production cut for anything that is not an
> erasure (a migration's restore branch, M2's extension test, a backfill run as a correction, a seed
> change) is recorded in two comments on the PR it serves, dates only, with no branch name, host or
> id: `restore branch cut <date>; to be deleted by <date + 7 days>`, then
> `restore branch deleted <date>` (`test branch` for a test branch; runbooks.md → "Cut a Neon
> RESTORE branch", and chunk 1's plan, M1 and M2). It never goes in the deletion ledger, which keeps
> only an erasure's branch. A rehearsal branch's comments
> ([rehearsal plan](../plans/td-neon-branch-rehearsal.md)) have the same shape but also give the
> time of the cut. notice.md's "Database backups" row and "What remains afterwards" named only the
> deletion's restore point; this re-read adds a migration's copy to both, the maintainer's wording to
> approve.
> 🔴 **§1a / §2 re-read 2026-12-01 for `BETA1-G1`** (lane O's O4 test): every column of the
> household tables is now named in §1a, or is an `id` or a content-free foreign key. No column,
> processor, reader, export or retention changed; the description caught up with what was stored.
> The notice's "Technical bits" then gained a sentence on stored save, change and
> hide times (approved by the maintainer), and §9 a residual for the ids and row times a correction keeps.
> 🔴 **§4 / §8 re-read 2026-11-30 for the nav rail's memory** ([plan](../plans/td-nav-rail-memory.md)):
> the rail's athlete list (public id, name, kind) is now also held in the browser tab's memory, so the
> rail can be drawn during a switch between athletes. Same audience as the rendered rail, which already
> showed those three values; projected to exactly them on the server, so nothing wider is sent.
> Nothing is persisted (no `localStorage`, `sessionStorage` or cookie) or sent anywhere. It is cleared
> on sign-out, at the sign-in page, or by a reload or full page load; the upper bound is the tab
> closing, a tab held in the back/forward cache included. It is not re-checked while the tab stays
> open: an erasure, archive, rename or member removal made elsewhere reaches an open tab when its next
> page renders the rail (any navigation, not only a reload), and until then the `/p/new` and `/programs` fallbacks draw the stored list without the
> id check the day page's fallback makes. No new column, processor, reader or export. notice.md: no
> change — the page's own rendered content held in the tab's memory, not stored in the browser; it
> ends with the tab.
> The day page's loading skeleton also draws its athlete switcher row (public id and name) from the
> same memory, after the same id check (`RememberedSwitcher`): a second reader of the same data;
> nothing new reaches the browser.
> 🔴 **§3 re-read 2026-11-19 for `CAT-3` P11-ii-a** ([plan](../plans/cat-3-p11-ii-option-taxonomy.md)): the
> builder's picker also lists every library row, so it is no longer the same list as the strength form's
> picker. It is reference data on global rows only (`movementIsCatalog()`, inside the global and live
> conditions), with no new category, reader, column or retention.
> 🔴 **§4 / §6 re-read 2026-11-19 for the export becoming the owner's** ([plan](../plans/fam-1-export-owner-only.md)
> PR B): who receives an export narrows to the household's owners; every login is an owner today, so
> no one receives less yet. No new column or processor; the refusal's Sentry event is the id-free
> `athlete authority refused` (two tags, no id; PROF-1 b), now also tagged `export_profile`, and the
> in-memory report cap gains one key per action (§8).
> 🔴 **§7 re-read 2026-11-19 for `CAT-3` A2-i** ([plan](../plans/cat-3-a2-i-catalog-seed.md)): the seed's
> public `migrate.yml` log carries counts only. The shadow report no longer names a slug a household also
> holds, and the catalog writer (`seedCatalog`) writes reference data only, with production's seed giving
> it nothing until A2-ii. No new column, processor, reader, export or retention.
> 🔴 **§1 / §1a re-read 2026-11-20 for `CAT-3` A2-ii** ([plan](../plans/cat-3-a2-ii-seed-switch.md)):
> production now holds the movement library's rows, global reference data (`movements` with a modality,
> `movement_equipment`, `movement_muscles`), written by the seed and shown to every household's picker.
> They describe movements, never a person, and survive a household's deletion. The seed's log stays
> counts only. A test library (`CATALOG_FIXTURE`) is read only on local and preview databases, never in
> production. No new category, column, processor, reader, export or retention.
> 🔴 **§7 re-read 2026-11-19 for the dead-limiter event**: Sentry now receives one id-free event when a
> rate limiter is down (two fixed tags), once per process per limiter. No new processor or data.
> 🔴 **§4 / §7 / §8 re-read 2026-11-19 for the FAM-1 export rate limit** ([plan](../plans/fam-1-export-owner-only.md)
> PR A): Upstash now also receives the signed-in person's Clerk user id on each zip export, under its own
> keyspace (`mat-plan:export:`), for up to about 20 minutes (twice its 10-minute window, the library's key TTL). No new column or stored data; the export's
> recipients are unchanged.
> 🔴 **§3 / §7 re-read 2026-11-19 for FAM-1 7b-ii** ([plan](../plans/fam-1-7b-builder-pages.md)):
> the workout pages (`/programs/[programId]/workouts/[workoutId]` and `/workouts/new`) are real, so
> the workout editor and "+ New item" are reachable from a screen; every builder text in §3 now is.
> No new column, processor or export, and nothing new is sent to the browser beyond the program's
> name and athletes (the Programs list's own entry) and the picker's options (first served by a page here; the same household-scoped list the strength form's picker already shows). A new workout's `workouts.client_id` is now minted on the device when the editor
> opens (it was the draft's). §7: a workout page's miss is reported as the workout read's was, and a
> workout of another of the household's own programs is no longer sent as a scope miss. The notice
> drops "aren't in the app yet" and its two "once … is in the app" sentences.
> 🔴 **§1b / §3 / §4 / §5 / §8 / §9 re-read 2026-11-26 for `CAT-3` R2, the fresh start's close-out**
> ([plan](../plans/priv-3-fresh-start-prep.md) D5): the seeded household is erased (step 3) and the old
> global movements are deleted (step 5); the report's R4 lines and its "modality but no
> CATALOG_MOVEMENTS slug" line read 0 at step 8. The movement-name residual is closed, no seeded
> household or athlete remains for §5's exception, and every global `movements` row is a catalog row
> the project wrote. Nothing new is stored, received or kept. `notice.md` gains its dated entry and
> drops the shared-name limitations.
> 🔴 **§5 re-read 2026-11-20 for `CAT-3` R1** ([plan](../plans/priv-3-fresh-start-prep.md) D2, D3): step
> 5's deletion of the old global movements is built, not run; §5 gains its paragraph and §8's
> movement-name row ends at step 5. It removes the legacy reference rows **and any unreferenced
> non-curated global row**, which may hold household-typed text. Nothing new is stored, received or
> kept; the report's new counts are numbers.
> 🔴 **§5 re-read 2026-11-19 for `CAT-3` R0** ([plan](../plans/priv-3-fresh-start-prep.md) D1): the
> fresh start's one-shot erasure is built, not run; §5 gains its paragraph. Nothing new is stored,
> received or kept, and the notice changes at the fresh start's close-out.
> 🔴 **§1 / §2 / §3 / §4 / §5 / §7 re-read 2026-11-18 for FAM-1 7b-i**
> ([plan](../plans/fam-1-7b-builder-pages.md) §Privacy): the Programs list and a program's page are
> real pages, so every builder action is registered; screens for the workout editor and "+ New
> item" came at 7b-ii, so at 7b-i a screen reached create, rename, the week and Copy. No new column, processor or
> export. Every "until 7b" sentence below is rewritten as reachable; §3's list gains the builder's
> texts; §4 says who sees who is on each program, `candidates` included; §7 names the program page's
> scope-miss report. The notice drops "coming" for programs, recounts the text boxes, names the
> builder's device ids and what a save hides, and says how to have a program, workout or typed item
> removed (runbook "Remove one program, workout or typed item on request").
> 🔴 **§5 / §8 re-read 2026-11-18** for `PRIV-3`'s "Remove one program, workout or typed item on
> request" (FAM-1 7b's H7): a third removal path, narrower than the athlete's erasure. Nothing new is
> stored; three retention sentences gain it. **Then (Q12):** a typed item's name can be replaced on the
> item and on every one of the household's logs of it, after consent: the one path that rewrites stored
> log text (`entries.movement_name`).
> **§1a / §5 / §9 re-read 2026-11-19 for FAM-1's e2e athlete** ([plan](../plans/fam-1-e2e-change-athlete.md)):
> the fixture seed writes a fourth synthetic profile, Athlete Four (a role name, `SEED_PROFILE_4_PUBLIC_ID`,
> in `SEED_PUBLIC_IDS`), and one test program on it. Test and preview databases only; no seed has ever
> written it to production. §5: as a seed id, it is refused by both removal procedures and leaves a test
> database by the preview reset. §9: one more deliberately committed zero-entropy id. No new column,
> processor, reader, export or retention. `notice.md`: no change (production never holds it). Accepted
> limit (OPS-2's allowlist, `seed.ts` → `assertFixturesTargetAllowed`): a mis-targeted hand-run of the
> fixture seed would add it to the live household, where only the fresh start removes it.
>
> 🔴 **§1a / §2 re-read 2026-11-06** for `PROF-1` a-0 ([plan](../plans/prof-1-athletes.md)): `profiles`
> gains **`client_id`** and **`archived_at`**, so **at a-0** this entry recorded two columns that
> existed and held nothing; both have since woken, each on its own dated line below. `client_id` is a
> **device-generated idempotency key — see §2 for what it actually encodes**. ⚠️ **`archived_at` is NOT
> a second soft delete** — an archived athlete is retained in full and still exports; it means "not
> currently training", and the notice must not describe it as a deletion.
> 🔴 **§1a / §2 re-read 2026-11-09** for `PROF-1` **a-1w** ([plan](../plans/prof-1-athletes.md)):
> 🔴 **§1a / §8 re-read 2026-11-11 for `V1-22` chunk 2: `entries.prescribed_snapshot` gains its
> writer.** No new column (it shipped in `0013`), no new processor, no new reader surface — the
> export already emitted these bytes. What IS new is a **retention property**, which is why this
> needed an entry rather than a shrug: a per-athlete prescribed load used to exist in exactly one
> place, `prescription_targets`, and vanished from every export the moment that row was edited,
> soft-deleted or its block superseded. The rendered value is now **copied onto the entry** and kept
> for the ENTRY's lifetime, so it outlives the prescription that asked for it. That is the point of
> the column — a CSV that changes under the reader is the defect it closes — but it is a longer
> life for one derived value, recorded in §8 below.
>
> **`profiles.client_id` gains its writer** (`createProfile`), so it leaves §1's "a writer appears for
> a column this file says is unused" list. The STORED value's characterisation is unchanged — **one
> sample per athlete**, device-chosen, never returned, never exported, never rendered — but gaining a
> writer added **one reachable behaviour the dark column did not have**, recorded in §2 rather than
> left to the reader: a spent key is **refused**, so a signed-in member can learn that some _other_
> household holds a given key. What keeps that unexploitable is the key's entropy and the fact that it
> is never echoed, which is why "never returned" is load-bearing and not a nicety. No new column, no
> new processor, no new retention, and the created row sits inside the existing export and deletion
> paths ([runbooks](../runbooks.md) → "Delete a household and everyone in it", step 12, which deletes
> `profiles` by `household_id`).
> 🔴 **§4 re-read 2026-11-10** for `PROF-1` **a-1d** ([plan](../plans/prof-1-athletes.md)): the
> duplicate warning is a **new reader surface for an ARCHIVED athlete's name**. A member adding a new
> athlete can now learn that an archived one of that name exists, and see its **stored spelling and
> kind**. ⚠️ **No new column, no new processor, no new retention, and no widening of who can read
> what**: `listHouseholdAthletes` already returns every archived name and `public_id` to every member,
> and `/settings` renders them with no owner gate — so the caller could already see this by opening
> that page. What changes is that the app now volunteers it in response to typing a name, which is
> worth recording because the trigger is new even though the audience is not.
> ⚠️ **The fold is lossy**, so the warning can name an athlete whose name merely folds equal (José/Jose,
> voiced kana, Devanagari vowel signs). The copy hedges — "looks like", never "already exists" — and
> shows the stored spelling, so a false positive is visible rather than asserted.
> 🔴 **§3 re-read 2026-11-09** for `PROF-1` **a-1u** ([plan](../plans/prof-1-athletes.md)): the add
> form at `/p/new` means an athlete's **name is CREATED in the app**, not only edited — `a-r` made
> `profiles.name` UI-editable, `a-1u` makes it UI-originated. **No new column, no new processor, no
> new retention, and the free-text count in §3 stays at three** (`a-r` already took it from two to
> three; a second writer of the same column adds no fourth box). What changes is **who types it
> first**: before `a-1u` every name in the database came from the seed file, so a deployment's
> athletes were named by whoever edited `seed.ts`. The notice gains the add screen beside the rename
> screen, and says plainly that a nickname is enough and that no birthdate is asked for.
> ⚠️ **`profiles.birthdate` is still unwritten and stays on §1's trigger list.** An add form is
> exactly where a birthdate field would be convenient to slip in, so the absence is recorded here
> rather than left merely true. 🔴 **It is NOT an open question** — it was asked during `a-r` and
> answered in [plan.md](../plan.md)'s `ID-1` row, keep-open item 5 (2026-11-07): the first write is a
> **new category of personal data about a minor**, so the ordering is **ADR → age policy module →
> first write**, and putting the field on this form would scatter the policy into a form.
> **Two things make that a gate rather than a preference, and both are this file's business:**
> [notice.md](./notice.md) publishes _"there is no age and no date of birth"_, which a first write
> makes **false**; and a date of birth is what makes COPPA's under-13 tier knowable, so holding one
> raises the regulatory floor the moment it exists — today with **zero readers**, since `kind`
> answers the one behavioural question (does this profile read the household's program) and
> supervision is answered by `household_members.role`.
> ✅ **Nothing is lost by waiting.** A birthdate is **static, not a time series**, so capturing it
> later reconstructs the athlete's age at every past date exactly — the gap costs no information, and
> `ID-1` owes an entry-and-correction surface for it regardless.
> ⚠️ **`MAX_HOUSEHOLD_ATHLETES` = 25** is now a user-visible limit rather than an internal one: a
> household at the cap is told so. It is a quota, not personal data, and needs no notice sentence —
> recorded here because the inventory is where "what the app will hold" is answered.
> 🔴 **§3 re-read 2026-11-07** for `PROF-1` **a-r** ([plan](../plans/prof-1-athletes.md)):
> `profiles.name` becomes **UI-editable** (the rename form at `/p/[id]/edit`), so the free-text count
> in §3 goes from **two** to **three**. No new column, no new processor and no new retention — the
> `UPDATE` **overwrites** the old name and keeps no history, which is a decision
> _(maintainer, 2026-11-07)_ and not an oversight: there is no `profile_name_history` table and no
> `previous_name` column, so a **mis-correction is unrecoverable from the app**. A later feature that
> wants rename history is adding storage about a minor and owes this file a row. ⚠️ The name is NOT
> sent to Sentry (`profile-actions.ts` passes neither `formData` nor `headers`) and is NOT exported.
> 🔴 **The notice needed ONE edit, for accuracy — and not the warning that was first drafted.** Two
> separate questions got conflated, so both answers are recorded here.
> **(a) The count: edited.** `notice.md`'s **"Two text boxes have no filter"** is the plain-language
> derivation of §3's own "two", the line this PR changed to three. A person can now type unfiltered
> text into a third box, so the published sentence had become false. It reads **three** now and says
> which of them reach the export (a name does not). Found by the privacy lens on #350, after a "no
> edit owed" conclusion had already been recorded here. **The lesson:** a count in §3 is a claim the
> notice restates in words, so changing it is a notice edit even when nothing new is stored.
> **(b) The "no undo" warning: NOT added** _(maintainer, 2026-11-07)_. A draft added _"Renaming an
> athlete replaces the old name — we keep no record of what it was before."_ It was removed before
> merge: **nothing requires it.** A privacy notice states what is held, by whom, and for how long;
> there is no obligation to disclose what is _not_ retained, and renaming without an undo is the
> ordinary behaviour of every product people already use. GDPR Art. 16 makes a rename the
> _exercise_ of the rectification right, not an event needing a caveat. The retention answer —
> "a previous name: not kept" — belongs in §8 below, which is evidence, not in the notice, which is
> for what a person needs to know. **Add a warning when a rule or a real harm asks for one.**
> 🔴 **§7 / §8 re-read 2026-11-05** for the **waitlist** (`INVITE-1`'s privacy half, arriving ahead of
> its plan because the setting was switched on in production): Clerk's access mode moved from
> `Invite-only` (`restricted`) to **`Waitlist`** (`waitlist`), observed on the production instance.
> **§7**: ⚠️ **A NEW DATA CATEGORY at an existing processor** — Clerk now stores the **email address of
> a person with no account and no household**, submitted on Clerk's own page. Every other identifier
> in this table belongs to someone who signed in; this one belongs to a stranger who did not.
> **§8**: its retention is **Clerk's setting and has not been read back** — the notice may carry no ⏳,
> so the gap is tracked here, as the Clerk-session row already is.
> ⚠️ **Where it is submitted matters and is recorded as observed:** the sign-in screen's "Join
> waitlist" link leaves this app for `accounts.mat-plan.dev/waitlist`, Clerk's hosted Account Portal.
> It is a sub-domain of this app's domain, so it reads as ours; **it is Clerk's page, it carries no
> link to the notice, and its only way back is "Sign in"**. So a stranger discloses an address on a
> page that discloses nothing — recorded as the open item, not as acceptable.
> ⏳ **Owed:** the retention console read, and a decision on whether to mount `<Waitlist />` on this
> app's own origin instead (`INVITE-1`).
>
> 🔴 **§4 / §7 / §8 re-read 2026-11-05** for `AUTH-1` **1d** ([plan](../plans/auth-1d-retire-the-gate.md)):
> the shared access code and everything that read it are deleted, so the boundary is a session with a
> `household_members` row and nothing else.
> **§4**: the public set loses `/gate` — three route groups, and `isUngatedPath` no longer exists.
> **§7**: ✅ **the first entry in this log recording a REDUCTION in what a processor receives.** The
> gate's limiter was the app's only IP-keyed one, so **Upstash stops being sent a visitor's IP
> address at all**; it now receives one identifier (the signed-in Clerk id) instead of two, and never
> an unauthenticated visitor's. ⚠️ Not purely a reduction in sensitivity — an IP is about a
> connection, a Clerk id is about a person and is stable across devices.
> **§8**: `mp_gate` is retired, and a browser still holding one is cleared by a `Max-Age=0` tombstone
> rather than left to expire.
> ⚠️ **One thing this chunk ADDS to what a processor holds, and it is not a reduction:** sign-up is
> invitation-only, but Google's consent screen runs **before** this app checks the invitation — so a
> refused address has already given Clerk its email, name and picture. `notice.md`'s 5 November
> section says so and states that such a record can be deleted without an invitation. ✅ **Partly answered
> 2026-11-05 on production, under `Invite-only`: the refusal is ON-ORIGIN** — Clerk renders _"New
> sign-ups are currently restricted."_ inside this app's own page, so a refused stranger is not sent
> off-origin (the 1d plan, lit-panel finding 5). ⏳ **Still unobserved: whether Clerk RETAINS a user
> record for that refusal.** The screen does not say and the app cannot tell — it is a console read.
> This row is where that gap stays tracked. ⚠️ The observation is bound to `Invite-only`; production
> moved to `Waitlist` the same day.
>
> ⚠️ **The staleness command below was RUN, not merely rewritten** (2026-11-05): against baseline
> `38f62de` it printed **38 commits**, which is why the baseline is advanced with this entry. Three of
> its watched paths changed here (`proxy.ts`, `lib/rate-limit.ts`, `lib/sentry-scrub.ts`) and one is
> **deleted** (`apps/web/lib/access-gate.ts`) — see the note under the command.
>
> **§4 / §8 re-read 2026-11-04** for `AUTH-1` **1c-4** ([plan](../plans/auth-1c-4-resolve-scope-from-session.md)):
> `getHouseholdScope()` stopped answering _"the one live household"_ and started answering _"this
> principal's household"_, which changed **who can read what** rather than what is stored — so §4 is
> the section that moves. Two of its rows gave reasons that are now false: the export row rested on
> _"the scope still resolves to the single live household"_, and the access-code row claimed **no
> per-person revocation**. Both corrected; the published notice derived from them was correcting in
> the understating direction, telling parents that removing someone from the household did **not**
> stop them when it now does. §8 gains one row — a Clerk account id held in **process memory** by the
> new scope-capture bound — because the code makes a retention claim and this is where this document
> evidences one. ⚠️ **Nothing new is stored and no processor changed**; `package.json` is untouched.
> **§7 re-read 2026-10-16** for `AUTH-1` chunk **1a** ([plan](../plans/auth-1-clerk-google.md)):
> `@clerk/nextjs@7.9.15` is now a dependency of `apps/web`, deployed to production — so **Clerk is a
> processor from this chunk**, on the inventory's own standard ("what the running system does"), and the
> §7 egress paragraph is rewritten rather than annotated. Also read this date, and recorded because the
> answers are not guessable: Clerk's SDK ships an anonymous **telemetry** collector that POSTs to
> `clerk-telemetry.com`, and a **keyless** path that would PROVISION a live Clerk application from a
> `pnpm dev` (`createAccountlessApplication`) — **both are pinned off in `apps/web/next.config.ts`**, in
> code rather than by env, which is why neither appears in §7's table. ⚠️ **Still owed, and deliberately
> not written as confirmed:** Clerk's **data region**, its **retention** for user records and sign-in
> logs (a §8 row), and the exact **OAuth scope list** — all three are console reads, and the console
> is now there to read: the production instance was configured 2026-10-29. ⚠️ So the reason these are
> unanswered is no longer "there is nothing to look at"; they are simply unread, and they remain boxes
> on [runbooks.md](../runbooks.md)'s AUTH-1 checklist.
>
> 🔴 **That changed at `AUTH-1` 1c-3b (2026-11-01), and this is the line that was false before it was
> rewritten.** Through 1a-1c-3a this file said _"1a holds **no** Clerk-held personal data: sign-in is
> not switched on, no instance is configured"_ — true then, and true because of the keys-absent
> branch in `apps/web/lib/clerk.ts` rather than by luck. **1c-3b makes a session required at all
> twelve entry points**, so from that deploy Clerk holds a user record and sign-in logs for every
> person who reaches the app, and Upstash holds a Clerk user id as a rate-limit key. The rows below
> say so. The three owed console reads — region, retention, scopes — are now **answerable** rather
> than hypothetical, and two of the three are still open.
> **§9 re-derived 2026-10-08** when `OSS-1`'s sweep landed — the real surface was wider than §9 recorded
> (two further classes), and §9 now says what is true after the sweep rather than what was owed before it.
> **§8 re-read 2026-10-15** for `PRIV-1`: the three vendor retention windows are **confirmed and
> dated** — Sentry **30 days** (Developer), Vercel runtime logs **24 hours** (Pro, no drains), Neon
> point-in-time **6 hours**. ⚠️ Neon's 6h is how far back a branch can be cut FROM; the 7-day restore
> branch is cut explicitly and persists on its own, so the two are not in conflict. Also this date:
> **`SENTRY_DSN` was absent from Vercel's Production scope**, so `Sentry.init` was a silent no-op and
> Sentry had been receiving nothing — the notice's Sentry row was false until it was set. Fixed; a
> redeploy carries it. The same silent-optional shape as `OPS-1`'s Upstash finding, now twice.
> **§1 / §4 / §8 re-read 2026-10-13** for `TEN-2d`: migration `0018` ran
> `VALIDATE CONSTRAINT movements_global_row_has_pattern` — **the first and only time anything in this
> system has scanned a real production row for this invariant**, because `db:verify` runs on PGlite.
> It passed. The read leak's residual is therefore no longer merely _named_, it is **measured**: the
> report-only census `movements-ownership-2026-10-11`, run against production on 2026-10-13, returned
> **35 `movements` rows, all 35 global and all 35 curated — 0 household-owned, 0 non-curated, 0
> cross-household references, 0 rows for `TEN-2c-1` to split, 0 `pattern IS NULL` blockers.** So §4's
> residual is structurally open and empirically empty, and `TEN-2c-1` is a no-op on current data.
> ⚠️ **A dated zero is not an invariant** — `TEN-2a`'s own rule — so it is re-measured immediately
> before the invite, and §9's clone-name obligation stands for the day it is non-zero.
> **§1 / §3 / §4 / §8 re-read 2026-10-12** for `TEN-2c`
> ([plan](../plans/ten-2c-drop-global-slug-unique.md)): migration `0017` dropped the non-partial
> `movements_slug_unique`, which closes the cross-household **denial** window and closes **none** of
> the **read** leak's residual — the rows already at `household_id IS NULL`. §4's owner therefore
> re-points to `TEN-2c-1` / `TEN-2b-2`, and §8's retention is unchanged by this PR.
> **§1 / §1b / §2 / §3 / §4 / §8 re-read 2026-10-10** for `TEN-2b`
> ([plan](../plans/ten-2b-scoped-movement-lookup.md)): the column **woke up** — `findOrCreateMovement`
> now reads and writes it — so `movements` moved from §1b to §1a, §2's row was **deleted** (it no longer
> holds nothing), re-review trigger 3 was discharged, and §8 gained the retention split. The residual
> that remains is the `TEN-2b→2c` fallback, not a scoping gap.
> **§1 / §2 / §4 / §8 re-read 2026-10-09** for `TEN-2a`
> ([plan](../plans/ten-2a-household-movements.md)): `movements.household_id` was added to
> `schema.ts` — nullable, **dark**, no reader and no writer — so the column is recorded in §2 and the
> classification change it will cause is named in §1 and §4 **before** it happens, not after.
>
> **Is it stale?** Run this; if it prints anything, re-read the sections those files feed:
>
> ```bash
> git log --oneline 38f62de..HEAD -- packages/db/src/schema.ts packages/db/src/queries \
>   packages/db/src/seed.ts packages/db/src/admit packages/db/scripts/corrections \
>   apps/web/lib/dal apps/web/proxy.ts apps/web/lib/access-gate.ts apps/web/lib/public-paths.ts \
>   apps/web/lib/clerk.ts apps/web/next.config.ts apps/web/sentry.server.config.ts \
>   apps/web/lib/sentry-scrub.ts apps/web/lib/rate-limit.ts .github/workflows
> ```
>
> ⚠️ **`packages/db/src/queries` joined that list at `AUTH-1` 1c-4, and the hole was exactly where the
> new boundary is.** `notice.md`'s published claim that removing someone from the household stops them
> rests entirely on the two `deleted_at IS NULL` conjuncts in
> `packages/db/src/queries/household-membership.ts` — a file the command printed nothing for, and whose
> own comment records that _"the first version of this function lost it"_. Third occurrence of this
> lesson; the two below are the first two.
>
> 🔴 **`apps/web/lib/access-gate.ts` is DELETED at `AUTH-1` 1d, and is deliberately still named in the
> command above.** `git log -- <deleted path>` still prints the commits that touched it, including the
> deletion itself — so leaving it in is what makes the removal visible to the next person who runs
> this. ⚠️ It will print nothing new ever again; `apps/web/lib/public-paths.ts` is the live file that
> defines the public surface, and it is already on the list.
> ⚠️ It joined that list at `PRIV-2`, and should have been on it from the start: it defined the public
> surface, and until then the command that watches the public surface did not watch it. `PRIV-2` —
> which added a second public route — would have printed nothing.
>
> ⚠️ **`AUTH-1` 1a added three more, and two of them are the same lesson again.** 1a **split**
> `access-gate.ts`, moving the public-surface list to `apps/web/lib/public-paths.ts` — so watching only
> the old path would have silently stopped watching the thing the warning above was added for, and 1d
> deletes `access-gate.ts` outright. `apps/web/lib/clerk.ts` decides whether a third party runs in the
> browser at all, and `apps/web/next.config.ts` is where this chunk pins Clerk's telemetry and keyless
> switches off — a change to either is a processor change, which is exactly what this command is for.
>
> 🔴 **§1 / §1a / §5 / §6 / §8 re-read 2026-11-16 for FAM-1 step 4a-i** ([plan](../plans/fam-1-family-program.md)):
> two tables (`workouts`, `block_day_workouts`) and two `program_blocks` columns (`kind`, `client_id`). New household
> free text with **no writer yet**; nothing exported; deleted with the household (runbook 9a, 9b).
>
> 🔴 **§1a / §5 / §8 re-read 2026-11-16 for FAM-1 step 4a-ii**: `sessions.workout_id`/`workout_name`,
> `supersets.prescription_group`, `entries.prescription_id`/`prescription_set`. No new table; no writer
> until step 11b; nothing exported until step 14 (the frozen workout name only).
>
> 🔴 **§2 / §6 re-read 2026-11-19 for FAM-1 step 14b** ([plan](../plans/fam-1-14-export.md)): the
> check-ins file carries every live entry with no movement that is not a bodyweight reading (practice,
> habits, calisthenics, conditioning, the old check-in metrics, Wake as a time of day). No new table,
> column, processor or retention. `entries.value_text` (no writer) and `entries.notes` are emitted
> there; a bodyweight reading never is.
>
> 🔴 **§1a / §3 / §6 re-read 2026-11-17 for FAM-1 step 14a** ([plan](../plans/fam-1-14-export.md)): the
> strength log gains a ninth column, `workout_name`, the frozen `sessions.workout_name` of a logged
> program row (household free text, exported as typed). Program rows fold to one row per item. No new
> table, column, processor or retention. Decided: the export names a program only through that frozen
> name and the rendered `prescribed` text on a logged row (§6). A hidden session lends nothing. Also
> corrected: `sessions.feel` is not exported (§3 said it was).
>
> 🔴 **§1 / §1a / §3 / §5 / §6 / §8 re-read 2026-11-16 for FAM-1 step 4b**: one table
> (`prescription_quantities`, prescribed targets) and six `prescriptions` columns (`workout_id`,
> `client_id`, `notes`, `rest_after`, `superset_label`, `superset_order`). No writer until step 6a;
> nothing exported; deleted with the household (runbook 8a), **not** with one athlete unless the
> household asks for a program only that athlete was on to go too (§8; runbook "Erase one athlete").
>
> 🔴 **§1 / §1a / §3 / §5 / §6 / §8 re-read 2026-11-16 for FAM-1 step 5**: two tables
> (`program_assignments`: which athlete is on which program, from and through which day;
> `program_assignment_weekdays`). Personal data about a child (A2 §8). No writer until step 6c; not
> exported; deleted with the household (runbook 9c, 9d) **and** with the athlete: the runbook's new
> "Erase one athlete" is the second path that removes rows.
>
> **§1 / §8 re-read 2026-11-17 for FAM-1 step 6c-i**: `putOn` writes `program_assignments` and its
> seven weekday rows; a put on the day of a take off reopens the same row (§8 already says so). Not
> called by any action until step 15. The test seed (`SEED_FIXTURES=1`, never production) puts its
> synthetic athletes on the fixture programs. No new column, processor or export change.
>
> **§1 re-read 2026-11-18 for FAM-1 step 6d-i**: `takeOff` closes a `program_assignments` row
> through today, or soft-deletes a start that has not begun (or began today with nothing logged). The
> closed row stays as history; the weekday rows stay. No new column, processor, log or export. Called
> by no action until step 15.
>
> **§8 re-read 2026-11-19 for the referrer policy** (`Referrer-Policy: no-referrer` → `same-origin`,
> plan td-form-before-hydration): requests to this origin now carry a `Referer` (the page they came
> from, which can name an athlete's public id and a day). It goes to this origin only: Vercel
> receives a header carrying a URL it already serves; Sentry receives none (`httpHeaders: false`, and
> `lib/sentry-scrub.ts` drops `referer`); Clerk receives none (its API is cross-origin, and its
> same-origin relay is disarmed and pinned). No cross-origin request carries one. ⚠️ Owed: a read of
> whether Vercel's runtime logs record `Referer`. The notice says nothing about referrers and stays
> true.
>
> **§1 re-read 2026-11-19 for FAM-1 step 6d-iii**: `putOn` now places a program in an athlete's
> order by the household's Programs list (a reopen at its old place). Only `program_assignments.idx`
> changes; no new column, processor, log or export. Called by no action until step 15.
>
> **§1 re-read 2026-11-18 for FAM-1 step 6d-ii**: `reorderPrograms` rewrites `program_assignments.idx`
> (an athlete's own order of their programs), inside the household only. No new column, processor, log
> or export. Called by `reorderProgramsAction` (`app/p/[profileId]/row-actions.ts`) since 15c PR 2,
> which the day page passes since 15c PR 3; the action changes no column, processor or export. §7: a
> refused Program order reports at most one public id through the existing scope-miss path: the
> athlete's on `not_found`, or, on `invalid`, the first program id that is not one of the household's
> live programs; a stale list of the household's own programs reports nothing; a thrown database error
> carries no ids (`quietDbErrors`).
>
> **§1 / §7 re-read 2026-11-18 for FAM-1 step 6c-ii**: two reads of `program_assignments` (the
> program page and the Programs list) show an athlete's name and programs to their own household, as
> the day page does, and their start and last day, which are new to a screen (the notice already lists
> them as stored). An archived athlete is on neither. Not reachable from a screen until 7b, which
> owes §4 and the notice a re-read: drop the "coming" line for programs, and say that anyone signed in
> to the household sees who is on each program, since and through which day. §7: the week's
> scope-miss report now checks every id the week names (the 50-id cap is gone); Sentry still
> receives at most one public id per refused request. No new column, processor or export.
>
> **§1 / §4 re-read 2026-11-20 for FAM-1 step 15c PR 3**: the athlete's day page passes
> `reorderProgramsAction`, so any signed-in member can change the order an athlete's programs show
> in (`program_assignments.idx`, already stored), and the notice now says so. Each program's name on
> the day page links to its program page, which the same members could already open from the
> Programs list. No new column, processor, log or export; §7 is unchanged (at most one public id per
> refused request, through the scope-miss path).
>
> **§1 / §4 / §7 re-read 2026-11-19 for FAM-1 step 15 PR 1**: `putOnAction` and `takeOffAction` call
> `putOn` and `takeOff` from the program page, for any signed-in member, so the notice now says a
> member can put an athlete on a program and take them off. Nothing new is stored: the rows and
> their start and last day were already listed. Each athlete's name under "Who's on it" links to
> their day page, which the same members could already open. §7: a refused Put on or Take off
> reports at most one public id (the program's, or the first athlete id the household does not
> have) through the existing scope-miss path; a thrown database error carries no ids
> (`quietDbErrors`). No new column, processor, log or export.
>
> **§1 / §4 re-read 2026-11-19 for FAM-1 step 15 PR 3**: Home's tiles name each live athlete's
> programs, and the day a program that has not begun yet starts, read once per page by
> `readProgramsByAthlete` inside the household. Home is shown to the same members who can already
> open the program pages and every athlete's page, and the notice already says they see which
> programs each athlete is on, so it is unchanged. An archived athlete has no tile. Nothing new is
> stored; no new column, processor, log or export.
>
> **§7 re-read 2026-11-16 for `SCALE-2`** ([plan.md](../plan.md#scale-2)): the processor table gains
> **Region** and **Agreement / transfer** columns. **No processor is added and nothing any processor
> receives changes.** Vercel functions are now pinned to `iad1` beside Neon `us-east-1`, which moves
> no data out of the US. The agreement column is ⏳ on every row: a recorded gap, not a claim. One
> receives-cell edit: the Clerk row's "⏳ Region and retention" tail now owes retention only.
>
> **§7 re-read 2026-11-16, the `SCALE-2` console reads:** the maintainer read Sentry's data region (US)
> and Vercel's function region (`iad1` only) in each console. Two Region cells and the paragraph below
> the table change; **nothing any processor receives changes.**

> 🔴 **§1a / §3 / §4 / §5 / §6 / §7 / §8 re-read 2026-12-24 for `MOV-1`'s rename screen**
> ([plan](../plans/beta1-g1b-chunk-8-catalog.md)): no new column or processor.
>
> - **§1a, §3:** a member can overwrite the `name` and `slug` of a movement their group typed. Each log's
>   `entries.movement_name` keeps the text it was logged with.
> - **§4:** the screen sends the browser each of the group's own items: its public id, its name, whether a
>   live log names it (never how many) and the library name it reads as. The day page's earlier logs now
>   show the current name of the group's own item, as its other rows do.
> - **§5:** any member can rename; the app records no author and keeps no old name on the item. If a log
>   points at another group's item (a known fault), that group can now change the item after it was logged;
>   the day page shows, and the log keeps, its own text. The export and workout editor of the
>   group whose log or program it is read the item itself, so they follow the rename.
> - **§6:** the export prints the item's current slug, so past rows follow a rename. The old text is in the
>   full copy only.
> - **§7:** a refused rename can send one public id, the movement's (`reportScopeMiss`).
> - **§8:** a rename is not a removal. The old text stays on the logs until it is replaced there on request
>   (Q12), or the athlete or the household is erased. The screen says so in the line under its heading.

> 🔴 **§5 re-read 2026-11-17 for `V1-9b` B1-2** ([plan](../plans/v1-9b-delete-and-restore.md)):
> no column, processor, reader audience or retention change. Restore all is built
> (`app/p/[profileId]/clear-day-actions.ts`) with **no caller until B2**; it answers counts only, so no
> hidden value leaves the server. B2 writes §4's line for a clear's time reaching the browser when the
> banner renders it (the un-tick's token, `day-shapes.ts`, too). The notice is unchanged until then.
> §8 too: a failed entry or athlete write no longer puts the row's values in Vercel's runtime log
> (`quietDbErrors`). Less reaches that log, so the notice, which promises no more than §8, stays true.

> 🔴 **§4 / §5 / §6 / §8 re-read 2026-11-19 for `V1-9b` B2-ii** ([plan](../plans/v1-9b-delete-and-restore.md)):
> Clear this day has its screen. No column, processor or retention change.
>
> - **§4:** a clear's time (`deleted_at` as six-digit UTC text) reaches the browser as the banner's
>   key for Restore all, with its count; the dialog's summary is counts and workout names the page
>   already shows. The audience is the household's, as for every day read.
> - **§5:** any member can clear an athlete's today and restore a clear while the day is today or
>   yesterday; the app records no author.
> - **§6:** a cleared day's entries leave the export, as every hidden row does, but unlike a cleared
>   weigh-in they can be restored in the app while the day is open; after that the full copy is the
>   way back.
> - **§8:** a clear hides entries only. The workout's `sessions` row (its frozen name, any `feel`
>   note) and its `supersets` rows stay, until the athlete or household is erased.
>   The notice says each of these (its "Clear this day" paragraph).

> 🔴 **§5 re-read 2026-11-19 for `V1-9b` B2-i** ([plan](../plans/v1-9b-delete-and-restore.md)):
> no column, processor, reader audience or retention change. Clear this day is built
> (`clearDayAction`, `app/p/[profileId]/clear-day-actions.ts`) with **no screen until B2-ii**; any
> member may call it, on today only. It answers a count, so no clear's token or entry value leaves the
> server. B2-ii writes §4, §5, §6 and §8's lines, and the notice, with the screen.

> 🔴 **§1a / §5 re-read 2026-11-17 for `V1-9b` B2-0** ([plan](../plans/v1-9b-delete-and-restore.md)):
> `entries.hide_reason`, one fixed value on hidden rows only. No new processor, reader audience or
> export change (the export already omits hidden rows); retention is the hidden row's (§5, §8).
> 🔴 **§1 / §1a / §1b re-read 2026-11-17 for `CAT-3` A1** ([plan](../plans/cat-3-a1-catalog-tables.md)):
> four tables and one column, all codes from fixed lists. `equipment` and `muscles` are reference
> data; `movement_equipment` and `movement_muscles` are in the household graph through their movement,
> but no writer makes a row for a household's own movement, so they hold reference data only once A2
> seeds them; `movements.modality` holds nothing yet. No new processor, reader, export or retention.
>
> 🔴 **§1b / §4 re-read 2026-11-20 for `CAT-3` P11-ii-b** ([plan](../plans/cat-3-p11-ii-option-taxonomy.md)):
> the program builder's picker now reads `movement_equipment` and `movement_muscles` for the library
> rows it lists. Those are global rows (the CHECK and `movementIsCatalog()` hold it), so the read
> carries reference data only, to the same members who already see the picker. No new category,
> processor, export or retention.

> 🔴 **§1a re-read 2026-11-17 for `PRIV-3` RC** ([plan](../plans/priv-3-rc-create-household.md)):
> `household_members.clerk_user_id` gains a second writer, the operator-run `create-household-…`
> correction (environment input, counts-only output). `households.name` is a fixed `'Home'` from every
> writer and joins re-review trigger 3's unused columns. No new column, processor, reader audience or
> export change.
> 🔴 **§1a / §5 / §9 re-read 2026-11-18 for `OPS-2` PR 1** ([plan](../plans/ops-2-split-the-seed.md)):
> production's seed writes reference data only, so it stops writing the seeded household's athletes
> and can no longer re-create them. No new processor, reader or retention. §5 gains the seed-id rule;
> §9's residual 5 is restated; the staleness command watches `seed.ts` and the corrections.

**Citation policy.** This file cites **path + symbol** (`access-gate.ts` → `PUBLIC_PATHS`), not
`path:line`. Line cites rot on the next edit above them, which [ADR 0006](../decisions/0006-household-addressing.md)
already paid for once (finding C2: ~20 cites resolving to unrelated text). Symbols are greppable and
survive.

**Re-review triggers.** The standing trigger is `AGENTS.md`'s privacy-lens list and
[review-pr](../../.claude/skills/review-pr/SKILL.md) rubric dimension 10 — the schema, the DAL, an
export, logging, a new dependency, a third-party call. **This file adds three deltas**, which are the
ways this inventory specifically goes wrong:

1. **A new processor**, or a change to what an existing one receives.
2. **A changed vendor retention window** (the three unconfirmed ones below, once confirmed).
3. **A writer appears for a column this file says is unused** — `profiles.birthdate`,
   `profiles.avatar`, `entries.notes`, `day_readiness.note`, `supersets.note`,
   `movements.cues`, `movements.video_url`, `households.synthetic` (`OBS-2`), the five columns `0033`
   added (`BETA1-G1` chunk 1 (a)): the first writer of an origin (chunk 2a, 2026-12-12) owed §4 a re-read, the
   notice's "What we store" opening and Training line, and the export decision in §6, all made; the
   first READ of origins (chunk 2b's day read) owed §4 again and re-opened §6's export decision, and the
   first copy (2c) the notice's word for it and `reps_origin_set`'s §2 row, all made at 2c
   (2026-12-22); the first writer of `origin_set` owes its §2 row, and the first writer of `no_copy` (G1b) owes the same again; `entries.amended` (also `0033`),
   whose first writer (2w7, 2026-12-27) re-read §4 (no new reader: the retried ✓ answers the device
   that sent it, and no read returns an entry's `client_id`) and found the notice's "when it was last changed" still covers it;
   `workout_moves` (`0036`): its first writer (chunk 2w 2w6, 2026-12-28) made the re-reads it owed and stores
   no `moved_by`; the first WRITER of `moved_by` owes §1a, §2, §4, §5, §6, §8 and the notice, and restoring moves owes §5;
   the three weekday columns `0035` left empty (`BETA1-G1` chunk 1 (b)), and with them the first writer that stores
   fewer than seven weekday rows for an assignment (chunk 2w's dated Put on or Change days, whichever merges first):
   it re-reads §1a's `program_assignment_weekdays` row (an athlete's own weekly schedule, with its dates) and §4;
   gives §2 the change ids' characterisation (a device-minted UUIDv7 holds a clock reading; one id across every row
   a change touched; whether it is returned to a device or logged); and, when the purge ships (the athlete's next
   schedule write hard-deletes their soft-deleted weekday rows older than 48 hours; with no later write nothing
   removes them), gives §8 that rule and §5 and notice.md ("Nothing automatically removes a hidden row") their correction,
   since both say nothing purges a soft-deleted row. It also checks that notice.md's "What we store" says a dropped day's past period is kept and
   that its list of ids a device mints covers a change of days, and that §8 says a stamp on a closed row has no
   expiry; a first writer of a
   non-`done` `status` (a skipped or failed set is a fact the notice's Training line does not name),
   `household_members.audience_statement_version` and `audience_statement_at` (`0037`, 13+ PR 3): **fired and answered
   2026-12-23** by 13+ PR 5's setup tick (§1a, §2, §8, the header, the notice; §4 still has no reader, and the dark
   test is narrowed to the one writer, never deleted), but for the trigger on which `create-household` refuses, which
   13+ PR 5b names; the join writer, the second (`joinHousehold`, `JOIN-1` PR 2, with no caller yet), owes the notice's "joining one is not built" and §8;
   `admissions.public_id` and `invited_by_member_id` (`0040`), whose first writer (`JOIN-1` PR 3) owes: §4 (the
   invited adult reads the sender's address and the group's name); §7 (Clerk is sent an address an admin typed);
   §8 (when an ended invite is removed); the notice's "the app does not record who did what" and its list of what
   stays after use, which gains the invite's id; and whether removing a member clears the invites they sent;
   `households.name` taking a value from a person rather than the fixed `'Home'` (`setupHousehold`, 2w1, 2026-12-16, stores the name
   the adult types, trimmed and length-capped; **fired and answered 2026-12-23** by 2w3, which put it on a screen: §1a, §3, §4, §6, §8
   and the notice), and (`CAT-3` A1) a
   writer of `movement_equipment` or `movement_muscles` for a household's own movement, or a relaxed
   `movements_household_row_has_no_modality`. "My equipment" (what a household owns, out of `CAT-3`'s
   scope) would be a new data category, owing §1a a row and the notice a sentence. A3 owes §5 a line
   if its by-difference delete can reach a household's movement. That is the exact
   mechanism by which the notice goes wrong first: not a new column, but an old one waking up.
   ✅ **This trigger has fired three times and worked each time.** `movements.household_id` was listed
   here with a named owner and a date; `TEN-2b` woke it on 2026-10-10, and the edits it predicted were
   made in that PR — `movements` moved §1b → §1a, §2's row went, and §1b's three claims and the
   notice's were corrected. **`profiles.archived_at` woke at `PROF-1` b** and **`profiles.client_id`
   at `PROF-1` a-1w**, and both left this list the same way. Each entry is removed because the column
   is now in use, not because the risk was dismissed.
   ⚠️ **The two `PROF-1` wakings are the reason to state how the trigger actually fires**: neither was
   noticed by a gate. `archived_at`'s row was corrected in its own PR; `client_id`'s was still reading
   "no writer yet" **after** the writer shipped, and a privacy lens on the implementation PR is what
   caught it. The trigger is a reviewer's checklist, not a check — so the column list above is the
   thing to read, not to assume someone else read.

---

## 1. What the database holds

**30 tables. TWENTY-THREE are household-reachable** and can hold personal data; seven are reference data. (`workouts` and `block_day_workouts` joined at FAM-1 4a-i, `prescription_quantities` at 4b, `program_assignments` and `program_assignment_weekdays` at 5. Since FAM-1 6a-ii `workouts` and `prescription_quantities` have a writer; since 7a-i the program DAL and its server actions call it, and since 7b-i the program builder's pages reach them. Since 6b `block_day_workouts` has one too, which a server action calls since 7a-ii and the program page reaches since 7b-i; Since 6c-i `program_assignments` and `program_assignment_weekdays` have one too (`putOn`, and `takeOff` since 6d-i), which the program page's Put on and Take off call since step 15 (`putOnAction`, `takeOffAction`); the others have none yet, below. `admissions` joined at `BETA1-G1` chunk 1 (d); `setupHousehold` (2w1) uses an admission and the admit correction (chunk 2w 2w2) writes one. `workout_moves` joined at chunk 1 (c); `moveWorkout` writes it since chunk 2w 2w6 (2026-12-28), and `moved_by` alone has no writer (§2).)
Listed exhaustively, including the ones holding nothing — **absence is a claim too**, and a reader
should be able to check coverage rather than trust it.

✅ **The count changed at `TEN-2b`, exactly as `TEN-2a` predicted it would** (it read _"becomes
thirteen / five at `TEN-2b`"_). `findOrCreateMovement` now writes `movements.household_id`, so a
`movements` row can be household-authored content and the table moved from §1b to **§1a**. Recorded
before it happened and then actually done — the classification change is the thing that goes wrong
quietly, and this is the mechanism that stopped it.

Every household-reachable table carries `created_at`, `updated_at` and `deleted_at` (`schema.ts` →
`timestamps`), and `deleted_at` is a **soft** delete — see §5. **Except** `movement_equipment` and
`movement_muscles` (`CAT-3` A1), which carry `created_at` only. Since `CAT-3` A2-ii (2026-11-20)
production's seed writes global rows for the movement library, which are reference data, hold nothing
about a person and survive a household's deletion (runbooks.md steps 10a, 10b delete only rows of
that household's own movements); a later catalog seed (A3) will update them by difference. A
household's own row (none exist) is deleted hard with its movement.

✅ **The table set is proved, not only listed** (re-read 2026-11-17, `PRIV-3` PR 1). §1a's twenty-three
tables are `HOUSEHOLD_GRAPH` in `packages/db/src/erasure/graph.ts` and §1b's seven are its
`REFERENCE_TABLES`. `db:verify`'s P1 (`PRIV-3`) fails when a table in the database is in neither list,
and when a table with a `household_id` or `profile_id` column is not in the graph. It proves the set
of tables. **Every column of those tables is now named** (`BETA1-G1`, 2026-12-01): each is in its
row's "Personal columns" cell below, or is one of two kinds held not personal (below the table).
`packages/db/src/privacy-inventory.test.ts` (`BETA1-G1` O4, #889) checks that mechanically: a column
of a graph table that is neither named in its row nor one of those two kinds fails it. The
descriptions themselves a reviewer checks.

### 1a. Household-reachable (personal data)

| Table                         | Personal columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `households`                  | **`name`** (NOT NULL): typed by the adult at setup (§3), prefilled `'Home'` (`HOUSEHOLD_DEFAULT_NAME`), which every by-hand writer uses; no app reader and not exported (§4, §6) · `synthetic` ⚠️ (reserved for `OBS-2`'s monitoring household: nothing reads or writes it, so every row holds the default `false`; §2) · `public_id` · `created_at` · `updated_at` · `deleted_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Typed at setup since 2w3 (2026-12-23); the seed and `create-household-…` write the constant. ⚠️ **A name a person types here is often a family name, and the notice tells the adult it is stored** (re-review trigger 3, answered).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `profiles`                    | **`name`** (free text, NOT NULL, **UI-editable since `PROF-1` a-r and UI-originated since `a-1u`** — §3; before a-1u every name came from `seed.ts`) · **`kind`** `'kid'｜'adult'` — **the column that marks a row as a minor** · `avatar` · `routine_config` (jsonb) · `birthdate` ⚠️ · `pin_hash` ⚠️ · `client_id` (device-generated idempotency key; **§2 has the characterisation** — a clock reading, not a device identifier; `PROF-1` a-0; **written since `PROF-1` a-1w** — one value per athlete, chosen by the device, never read back out: the create returns the `public_id`) · `archived_at` (**written since `PROF-1` b** — not a deletion, "not currently training"; §8 has the retention and §4 the new reader surface. 🔴 **No new CATEGORY of personal data** — no health value, no identifier, no reader outside the household — ⚠️ **but not nothing about the person either:** the value is the date a named child stopped training, which is a participation fact about them. What keeps it narrow is that nothing renders or derives from it — `archived: boolean` is all any DTO exposes — `COALESCE` keeps only the FIRST date, and a restore erases it, so no archive history accumulates (the row's `updated_at` does keep the time of the last archive or restore). An earlier draft called it "a timestamp about a training state, not about the person", which a privacy lens correctly called an overstatement.) · `created_at` · `updated_at` · `deleted_at` · `public_id` (the athlete's id in every URL, the export's directory name and the deletion ledger) | `public_id` (UUIDv7) is the URL segment and the CSV directory. ⚠️ see §2. Since `OPS-2` PR 1 production's seed writes no `profiles` or `households` row; migration 0001 and `create-household` are the production writers of `households`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `entries`                     | **`value_num`** — the **bodyweight** value, and also a **wrestling practice's minutes** (typed since V1-24 3b-life-b), a check-in's value, and historical Wake clock-minutes (no longer written) · `movement_name` · `notes` ⚠️ · `value_text` ⚠️ · `context` ⚠️ · `scheme` ⚠️ · `raw_load` · `raw_reps` · `prescribed_snapshot` _(written since V1-22 chunk 2: the prescription as rendered on the day the set was logged, composed from `prescriptions` + `prescription_targets`; export-only, never rendered in-app — pinned by `apps/web/test/prescribed-snapshot-is-contained.test.ts`)_ · `activity_date` · `kind` · `metric_key` · `activity_type_id` · `unit` (what was recorded: a set, a weigh-in, a check-in, and in what unit; `metric_key = bodyweight` is what marks the health value) · `status` (`done`, `skipped` or `sub_failure`; every writer stores `done` today) · `prescription_set` · `superset_order` (which prescribed set, and the order within a superset) · `hide_reason` (`clear_day`: the person cleared the whole day) · `event_at` (a UTC instant for a timed activity; written by the old Wake check-in, no caller passes it today) · `public_id` · `client_id` · `created_at` · `updated_at` · `deleted_at` · `profile_id` (the link that makes the row a named athlete's) · `movement_id` (which movement they did, often a global catalog row) · `prescription_id` (which prescribed item the athlete logged against; an ADR 0008 purge clears it and `prescription_set` keeps the history) · `amended` (`0033`, since 2w7: amended since ✓; §2)           | The central log row. `client_id` (UUIDv7) is a device-generated idempotency key — technical, and here genuinely **device-linkable**: unlike `profiles.client_id`, there are MANY samples per device, and a clock offset measured against `created_at` across many rows is a known fingerprinting signal. ⚠️ Same column name, different exposure — see §2. **FAM-1 4a-ii:** `prescription_id` · `prescription_set` (which prescription and set row a ✓ logged; a link and an ordinal, no free text); written since 11b (`writers/day/log-row.ts`). **V1-9b B2-0:** `hide_reason` — **no new category of personal data**: one fixed value, `'clear_day'`, saying a hidden row was hidden by Clear this day. It describes an action on a child's row, not new content about them, and nothing outside the household reads it. Held only on hidden rows, for the hidden row's life, which nothing purges today (§5, §8); removed with the household or the erased athlete, and by `PRIV-3`'s purge once it is built. **`0033`:** `amended` is set on logged set rows only; a writer that sets it on a weigh-in or practice entry owes a re-read.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `entry_sets`                  | `reps` · `is_bodyweight` · `is_band` · `idx` · `status` (`done`, `skipped` or `sub_failure`: whether the set was completed, skipped or failed; every writer stores `done` today) · `public_id` · `client_id` · `created_at` · `updated_at` · `deleted_at` · `reps_origin` · `reps_origin_set` (Beta 1 chunk 1 (a), migration `0033`: how the reps were entered, `typed`, `copied`, `prescribed` or `last`, and the set a copied value came from. **Written since chunk 2a** by the ✓ and Change, `typed` or `prescribed`, derived by the server from what was sent; NULL on rows before it. **`copied`, with `reps_origin_set`, written since chunk 2c** by a ✓ with its reps left empty)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Training load per set. Since `0033`, also how each number was entered, which says something about the athlete's session (a typed number versus a prescribed one accepted).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `entry_set_quantities`        | **`value_num`** (NOT NULL) + `slot` / `dimension` / `unit` · `client_id` · `created_at` · `updated_at` · `deleted_at` · `value_origin` · `origin_set` ⚠️ (Beta 1 chunk 1 (a), migration `0033`: how the value was entered and the set it was copied from, as `entry_sets`' pair; `value_origin` **written since chunk 2a**, as `reps_origin`) · `no_copy` ⚠️ (also `0033`: set by the server when it judged a weight the athlete kept far above its reference, the target or the last weight logged (spec L9). A derived mark about the athlete's load, not how the number was entered. TRUE or NULL, never FALSE (`entry_set_quantities_no_copy_check`). Its writer is G1b's) — `origin_set` and `no_copy` have no writer yet, §2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | The weight actually lifted. No free text. Since `0033`, also how it was entered and, once G1b writes `no_copy`, whether the server judged it far above its reference.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `sessions`                    | **`feel`** (free text) · `activity_date` · `logged_at` · `session_type` · `day_role` · `source` · **`workout_name`** (the workout's name, frozen at log time: free text, §8) · `status` (`done` or `skipped`, a session's; every writer stores `done` today) · `public_id` · `client_id` · `created_at` · `updated_at` · `deleted_at` · `profile_id` (the link that makes the row a named athlete's) · `workout_id` (which workout they did; with `workout_name`, personal, as the Notes say)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `feel` had no writer since FAM-1 12f; only rows written before hold it (§3) — two until `PROF-1` a-r. **FAM-1 4a-ii:** `workout_id` (which workout) · **`workout_name`** (that workout's name frozen at log time: household free text). Together they say **which child did which workout on which day**: personal data, not household config (ADR 0007 A2 §8). **Written by `logRow` since 11b** (lane E); `workout_name` is **exported** as the strength log's ninth column since 14a.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `supersets`                   | `label` (free text) · `note` ⚠️ (free text) · `prescription_group` (the program's superset label, copied at log time: free text a household typed) · `public_id` · `client_id` · `created_at` · `updated_at` · `deleted_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `label` is writer-reachable; `note` has no writer. **FAM-1 4a-ii:** **`prescription_group`**, a copy of the author's typed group label (free text); written since 11b (`writers/day/log-row.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `day_readiness`               | **`gate_color`** green/yellow/red · `note` ⚠️ · `readiness_date` · `public_id` · `created_at` · `updated_at` · `deleted_at` · `profile_id` (the link that makes the row a named athlete's)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A daily readiness signal about a child. `note` has no writer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `ramp_targets`                | **`target_value`** (NOT NULL) · `metric_key` · `week_start` · `public_id` · `created_at` · `updated_at` · `deleted_at` · `profile_id` (the link that makes the row a named athlete's)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | A prescribed target for a named athlete. No production writer since `OPS-2` PR 1 (the seed's ramp expansion and its schedule are deleted); holds nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `program_blocks`              | `name` · `notes` (both free text) · `slug` · `kind` (`legacy`/`template`, FAM-1 4a-i) · `client_id` (a device-minted id, FAM-1 4a-i; NULL on the seeded block) · `starter_slug` (which starter program it copies, chunk 1 (e); set only by `copyStarter`, which no page passes until 2w11, else NULL) · `public_id` · `created_at` · `updated_at` · `deleted_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Household-scoped by `household_id`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `workouts`                    | **`name`** · **`description`** · **`copied_from_program_name`** (all free text) · `client_id` · `public_id` · `created_at` · `updated_at` · `deleted_at` · `copied_from_workout_id` (which workout this one was copied from, beside `copied_from_program_name`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | FAM-1 4a-i. A household's own workout in a program it builds. **A writer since FAM-1 6a-ii (`saveWorkout`), and since 6a-iii-b a second (`copyWorkout`, which also writes `copied_from_program_name`; not reachable until 7a-ii); since 7a-i `saveWorkout` is called only from the program DAL (`apps/web/lib/dal/program/`), behind server actions the program pages import since 7b-i.** `apps/web/test/program-imports.test.ts` holds both. Deleted with the household (`runbooks.md` step 9b).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `block_day_workouts`          | **`label`** (free text) · `weekday` · `idx` · `created_at` · `updated_at` · `deleted_at` · `workout_id` (which workout the household put on that weekday; its only foreign key is the composite one to `workouts (id, block_id)`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | FAM-1 4a-i. The week template: which workout on which weekday. **A writer since FAM-1 6b (`saveWeek`), and since 6a-iii-b a second (`copyWorkout`, which writes a copy's slots and their typed `label`), a Server Action since 7a-ii; the week editor and Copy reach it since 7b-i** (`program-imports.test.ts` holds who imports the actions, as for `workouts`). A slot taken off a day is hidden, not deleted, and its label stays until the household is deleted, or the program is removed at "Erase one athlete" (§8). Deleted with the household (step 9a).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `prescriptions`               | `target_reps` (verbatim free text) · `sets` · `day_role` · `idx` · since FAM-1 4b: **`notes`** (written since 6a-ii, and since 6a-iii-b also by `copyWorkout`, which copies it; reachable from the workout editor since 7b; the author's instructions per item, free text up to `FREE_TEXT_NOTE_MAX`; in a wrestling household the predictable content is a weight target or an injury note about a named child) · **`rest_after`** · **`superset_label`** (both free text) · `superset_order` · `workout_id` · `client_id` (a device-minted id per item card, §2) · `public_id` · `created_at` · `updated_at` · `deleted_at` · `movement_id` (which movement the athlete is prescribed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Household-scoped via `block_id`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `prescription_quantities`     | **`value_min`** · **`value_max`** (a prescribed target: one number, or a range once `TGT-1` writes `value_max`; no FAM-1 writer sets one; `copyWorkout` copies a stored one as it is) · `slot` · `dimension` · `unit` · `created_at` · `updated_at` · `deleted_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | FAM-1 4b. No free text. Household-scoped through prescription → block (no profile column); **becomes a per-athlete prescribed LOAD once a program is assigned to one athlete (`program_assignments`, written from step 6c)**. Written since FAM-1 6a-ii (`saveWorkout`), and since 6a-iii-b copied by `copyWorkout`; reachable from a screen since 7b-i. Deleted with the household (`runbooks.md` step 8a); not with one athlete unless the household asks (§8; "Erase one athlete")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `program_assignments`         | `profile_id` · `block_id` · **`active_from`** · **`active_to`** (the inclusive last day) · `idx` (the athlete's program order) · `public_id` · `created_at` · `updated_at` · `deleted_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | FAM-1 step 5. **Which child is on which program, from when and until when** (ADR 0007 A2 §8): no free text, but a fact about a named athlete. A closed row (taken off) stays as history; one taken off before it started, or on its first day with nothing logged, is soft-deleted; putting the athlete back on the day they were taken off reopens the same row (Amendment 4). `public_id` is the row's address for ASSIGN-1; never exported, never logged. Written since 6c-i (`putOn`), 6d-ii (`reorderPrograms`, the order's `idx`) and 6d-i (`takeOff`, which ends a stretch today or soft-deletes a start not begun, or begun today with nothing logged), called since step 15 by `putOnAction` and `takeOffAction` (the program page's Put on and Take off, any signed-in member, through `lib/dal/program/writes.ts`), and since 15c PR 3 by `reorderProgramsAction` (the day page's Program order, any signed-in member, the order's `idx` only; the stay-dark test limits the writers' importers to `lib/dal/program/`); re-read at step 15, when the notice gained the sentence that a member can put an athlete on a program and take them off. The test seed (`SEED_FIXTURES=1`, never production) puts its synthetic fixture athletes on the fixture programs, and Athlete Four on the e2e test program (`seed-e2e.ts`). Read since 6c-ii by `readProgramView` and `readProgramList` (who is on a program, since and through which day, their other programs), and by `readProgramsByAthlete` (each athlete's programs and the day each starts), inside the household only; shown on the program pages since 7b-i, and on Home's athlete tiles since 15 PR 3, to every member (§4). Deleted with the household (`runbooks.md` 9d) and with the athlete ("Erase one athlete")                                                                                                                                                                                                                                                                                                                |
| `program_assignment_weekdays` | `assignment_id` · `weekday` · `created_at` · `updated_at` · `deleted_at` · `effective_from` (`0035`: the assignment's `active_from`, backfilled) · `effective_to` ⚠️ · `opened_by_change_id` ⚠️ · `closed_by_change_id` ⚠️ (`BETA1-G1` chunk 1 (b): no writer yet; device-minted UUIDv7s, §2)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | FAM-1 step 5. In FAM-1 all seven rows are always written (`putOn`, since 6c-i), so it carries nothing per-athlete yet. ⚠️ **It becomes a child's weekly schedule, with the dates each day was due between, at `BETA1-G1` chunk 2w's dated Put on or Change days, whichever first stores fewer than seven weekday rows for an assignment (ASSIGN-1's before Beta 1), which owes this row a re-read.** Since `0035` each row has columns for its dates and for the Change days ids that open or close it; today only `effective_from` holds a value: on rows that existed at the migration, and since chunk 2w 2w4 on every row Put on writes (its start day, the assignment's `active_from`); a row put on between the two was dated the same way by `0039` (`BETA1-G1` chunk 1 (f)), whose CHECK refuses a row with none. No `public_id`. Deleted with its assignment (`runbooks.md` 9c; "Erase one athlete")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `prescription_targets`        | **`load`** · **`reps`** (both verbatim free text) · `public_id` · `created_at` · `updated_at` · `deleted_at` · `profile_id` (the link that makes the row a named athlete's)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **A per-minor prescribed load.** Joins a prescription to a profile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `movements`                   | **`name`** · `slug` (derived from the same text) · `tracking_type` (how a household's own item is logged, chosen when it is made) · `pattern` · `unit_default` · `is_bodyweight` · `modality` (on a household's own row these are NULL or a fixed default: its writer, `movement-catalog.ts`, never takes them from what a person types; on a global row they are the catalog's) · `video_url` ⚠️ · `cues` ⚠️ (free text with no writer, §2) · `public_id` · `created_at` · `updated_at` · `deleted_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 🔴 **Moved here from §1b at `TEN-2b`** — `household_id` now identifies the household that typed the name. Only the rows with a non-NULL `household_id` are personal; the seeded catalog rows (`household_id IS NULL`) are reference data and stay. ⚠️ `deleted_at` is **not** a soft delete here — nothing may set it, and the deletion procedure deletes these rows **hard** (`runbooks.md` step 11), unlike every other row in this table of tables. **`tracking_type`** (FAM-1 step 3) is one of seven fixed values (`TRACKING_TYPES`), never free text: built-ins were typed by migration 0022, and a household's own row holds the column default unless the program builder's new-item writer (`newItem`, FAM-1 6a-iii-a; not reachable from the app until step 7a-ii) passes the type a person picked. It says how an item is logged, nothing about the person. **`modality`** ⚠️ (`CAT-3` A1) is one of four fixed values (`MODALITIES`); only the movement-library seed writes it, on global rows, and the database refuses it on a household row (`movements_household_row_has_no_modality`). `newItem` writes `name` (as typed) and `slug` the same way the strength path's resolver does, unless an item the household can use already has the same name, ignoring case, spacing, punctuation and a plural `s`, or the same short name (`RDL`), or a name an abbreviation spells (`DB row` for Dumbbell row). **From step 7a-ii, `movementOptions` lists every live household item to anyone building a program in the household, used or not** (maintainer, 2026-11-17). Any member can rename one (`MOV-1`, `/settings/movements`): `name` and `slug` are overwritten with no history, and no log is rewritten. Nothing in the app removes one, so an item stays listed, under its current name, until the household is deleted or a correction removes it; a person's name typed as one also stays on its logs until it is replaced there on request (runbooks.md, "Remove one program", Q12). The notice's "Movement names" sentence says "stored", not "shown": 7a-ii owes that wording. |
| `movement_equipment`          | `movement_id` · `equipment_code` (a code from `EQUIPMENT`) ⚠️ · `created_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 🔴 **New at `CAT-3` A1.** Personal only on a household's own movement, and no writer makes one: none exists, and `db:verify`'s S4 proof shows the seed makes none. Every row the catalog seed writes (A2) is on a global movement, is matched by no household's `householdRows`, and is reference data that survives a deletion (`runbooks.md` step 10a). No `household_id`: ownership is its movement's.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `movement_muscles`            | `movement_id` · `muscle_code` (a code from `MUSCLES`) · `role` (primary or secondary) ⚠️ · `created_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 🔴 **New at `CAT-3` A1**, the same as `movement_equipment` (step 10b). Anatomy of a movement, never of a person: nothing here is per athlete. A per-athlete body map would derive load per muscle from entries joined to this table, which would be derived data about a child and owes its own row when it is planned.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `household_members`           | **`clerk_user_id`** (NOT NULL) — Clerk's own account id for a named adult · `role` · `public_id` · `created_at` · `updated_at` · `deleted_at` · `audience_statement_version` · `audience_statement_at` (the adult's 13+ statement: which version they ticked, and when; set when setup makes the membership, since 13+ PR 5, or when an invited adult joins, once a screen offers it; both NULL when a correction binds an account by hand, §8) (`created_at` is when the account was bound to the household, by `setupHousehold` for a household's first owner or by a maintainer-run correction; it is not when the adult agreed to anything: `audience_statement_at` is)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 🔴 **New at `AUTH-1` 1b, and a NEW IDENTIFIER CLASS for this database**: a stable third-party account id, not generated here and not meaningful only here. **No email column** — the address and the Google identifier live in Clerk (§7), so this stores the opaque id and nothing else. Nothing reads the table until 1c. **Three writers:** `setupHousehold` (the household's first owner; reachable from `/p` since 2w3), and two maintainer-run corrections: `household-claim-…` and, since `PRIV-3` RC, `create-household-…`, which creates a household and binds a list of accounts to it. Its input is the environment only, passed inline on the one command and never exported **by procedure** (the runbook says so; nothing enforces it), and its output is counts and positions only, errors included; nothing under `.github/` may name it (`fixture-member-is-contained.test.ts`). ⚠️ **`household-claim-…` is different on purpose:** its dry run prints the full household and account ids, because that line is the operator's check against the Clerk dashboard, so its output is **not** safe to paste anywhere public. Its database-error path is not redacted yet; `PRIV-3` 2b's runner-wide catch adopts `redact.ts` for it. ⚠️ A soft-deleted membership retains the identifier indefinitely — see §5 and §8.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `admissions`                  | **`email`** (an invited adult's address, lower-case; NULL once used) · `expires_at` · `used_at` · `used_client_id` (the setup call's UUIDv7, minted by the server for the setup page: the replay's evidence) · `household_id` (the household the admission set up; on a join admission, set at issue, which nothing writes yet) · ⚠️ `public_id` (an invite's own id, a UUIDv7 the server will mint, so a clock reading of when it was sent; kept after use; none on a create) · ⚠️ `invited_by_member_id` (**which adult sent an unused invite:** a membership id, never an address; NULL once used) · `created_at` (when the address was admitted) · `updated_at` — written by the admit correction (`BETA1-G1` chunk 2w 2w2, an operator's script) and used by `setupHousehold` (2w1)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 🔴 **New at `BETA1-G1` chunk 1 (d), migration `0034` (2026-12-11), and the database's FIRST EMAIL COLUMN** (`household_members` stores none, deliberately). A **create** admission (unused, `household_id` NULL) lets one email set up a new household at its first sign-in; a **join** admission (an invite: a household, a public id and a sender, all set while unused; `JOIN-1` PR 1, migration `0040`) can be used or ended (`joinHousehold`, `declineInvite`, `JOIN-1` PR 2) by code nothing calls yet, and nothing can make one until PR 3. Setup's replay reads whether a used row has a public id, and the admit core only whether an address has an invite. Always about an adult the maintainer invited, **never a child**. **Writer:** chunk 2w's maintainer-run admit correction, after Clerk's invitation (§7). **Readers:** the home page's setup check, `setupHousehold`, which uses it, and the correction itself (§4). **The email is held until the admission is used, when that same write clears it (`admissions_used_cleared_check`), or, unused, until the correction removes it: `admit --remove`, `admit --fresh` or `--recover` replacing an expired row, or the purge, run by hand each week once 30 days have passed since it expired, or 7 for an invite** (§8). A used row keeps only when it was used, the setup call's id, the household and, if it was an invite, its public id. **Erasure:** a used or join row is in `HOUSEHOLD_GRAPH` (`household_id = H`) and goes with its household; an unused create admission names no household, so no erasure reaches it: `admit --remove` does, for each address the adult was admitted at (runbooks.md → Delete a household step 5b; Leaving, "Before setup"), and otherwise the purge. Hard-deleted: no `deleted_at`. No row leaves the server today; an invite's `public_id` will, with `JOIN-1`'s screens. **Never exported** (§6), and **never restored by `OPS-3`** (`RESTORE_PLAN` skips it: access is never restored by copy).                                                                                        |
| `workout_moves`               | `profile_id` · `assignment_id` · `workout_id` · `first_due_day` · `from_day` · `to_day` · `reason` · **`moved_by`** ⚠️ (which household member moved it; never written, §2) · `change_id` (the move's device-minted UUIDv7) · `superseded_at` · `superseded_by_change_id` · `cleared_at` · `cleared_by_client_id` · `created_at` · `updated_at`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 🔴 **New at `BETA1-G1` chunk 1 (c), migration `0036` (2026-12-16).** One row per move of one workout an athlete was due to do: the day it was first due, the day it moved from and to, an optional reason from a fixed list (no free text), and a column for who moved it, **which no writer fills**: `moveWorkout` leaves it NULL _(maintainer, 2026-12-28)_. A later move marks the earlier row (`superseded_*`) and a move home marks the whole chain (`cleared_*`, which also clears its reason); the rows are kept, so the table holds where a workout sat before. **Written by `moveWorkout`** (chunk 2w 2w6, 2026-12-28). The day page and a program's page read the active rows, never `moved_by` (`scheduleFacts`, 2w5); the ✓, un-tick and Change writers read the active rows. A cleared row is hard-deleted at that athlete's next schedule write once 48 hours have passed (`purgeScheduleHistory`). Not restored by `OPS-3` today (`RESTORE_PLAN` skips it). No `public_id`, no `deleted_at`. **Erasure:** in `HOUSEHOLD_GRAPH` (`profile_id` in H AND `assignment_id` H's) and `ATHLETE_GRAPH`; `moved_by` is `ON DELETE SET NULL`, and pre-flight (j) refuses a household's erasure while another household's move names one of its members; with no writer of `moved_by`, neither has a row to act on. A move of a workout refuses that workout's or program's removal (`moves`). **Not exported** (§6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

⚠️ **marks a column that holds nothing today** — no writer anywhere. See §2.

**`profiles.kind` since the 13+ direction:** `kid` means 13–17 and `adult` 18 or older (13+ decided
item 2, 2026-12-16). Copy only: the values stay, and the screens' words change in 13+ PR 4.

**Row bookkeeping is listed as personal on purpose** (`BETA1-G1`, 2026-12-01). On a row about a
named person, `created_at` says when they logged or were added, `deleted_at` when something was
hidden, and a `public_id` or `client_id` is a UUIDv7, which carries its creation time (§2 calls it a
clock reading). So each is in its table's cell above, as are the codes that say what was recorded
(`kind`, `unit`, `metric_key`, `activity_type_id`, a `status`). `updated_at` is listed for the same reason as `created_at`: it says when a named
person last changed something. **Two kinds of column are held not personal, and are the only ones left out of the cells:** a
table's identity key `id` (an internal counter that never leaves the server), and a foreign key to
another household table's `id` that only says which listed row this one belongs to (a set's
`entry_id`, an entry's `session_id`) and carries no content of its own. A foreign key that says
something about the person is named in its cell: which athlete (`profile_id`), which movement, workout or prescribed
item they did (`movement_id`, `workout_id`, `entries.prescription_id`), which workout a week slot
holds (`block_day_workouts.workout_id`) and which one a copy came from (`copied_from_workout_id`),
as `program_assignments.profile_id` already was. `prescriptions.block_id` and
`block_day_workouts.block_id` stay out: each also sits in the composite consistency key to
`workouts (id, block_id)`, but its own plain key to `program_blocks.id` only says which program the
row belongs to.
Every column is erased with its row: all twenty-three tables are in `HOUSEHOLD_GRAPH`. None of the
newly named ones is exported except `sessions.workout_name`, an entry's and a set's `status` (which
the strength log renders as a skipped or failed set), and an entry's activity, metric and unit in the
check-ins file; the rest come only with the full copy on request, as the notice says. ✅ **The notice says so since 2026-12-01:** its "Technical bits" names the time each thing was saved, last changed and hidden _(the maintainer approved it)_.

**Extras** (Beta 1 G1 chunk 2w 2w8): an exercise done outside the program is an ordinary `entries`
row with its `entry_sets` and `entry_set_quantities`, holding no program item and no session. No new
column, reader or recipient: it is read on the athlete's own day, erased with the athlete or the
household, and exported in the month's strength log with no workout name. A
distance is stored with the unit the person picks (`entries.unit`, `entry_set_quantities.unit`). Each of its numbers stores
the origin `typed`, which describes the number and not the unit, so extras are a third writer of origins beside the ✓ and Change. **A removed
extra is hidden, not erased:** the page offers Undo for the last one removed, until
the next Remove, an Add answered with its sheet open, or the page is left, and no screen lists a hidden one (the server would
take it back only while its day is today or yesterday and lists fewer than 70 extras:
`MAX_DAY_EXTRAS`, which counts no removed one, so nothing caps how many hidden ones a day keeps). It is left out of the export, and is kept until the athlete or the household is erased. Unlike an un-ticked
row, it is never reused, so each Remove leaves one more hidden row. The day page's
"Add an extra", Remove and Undo write them, for any member of the household. The items to pick from come
from a read of their own, `GET /programs/items`: the household's own items and the library, the list
the builder's picker already shows the same members, never cached and nothing logged. **The notice
says so since 2026-12-29:** what an extra stores, that the app records its reps, time or count was
typed, that Remove hides one, with a short Undo, and that a day already listing 70 extras takes none
back; and since 2026-12-30, that an extra can hold a distance, stored with the unit picked.

### 1b. Reference data (no personal content)

`units` · `equipment` · `muscles` · `quantity_slots` · `activity_type_categories` · `activity_types` ·
`metric_definitions` — seeded catalogs of codes and labels (`equipment` and `muscles`, `CAT-3` A1, hold
codes only; their labels are in shared code). Nothing about a person, and nothing writes to them from the app,
so they are not deleted when a household is deleted: there is nothing of theirs in them.

🔴 **`movements` LEFT this section at `TEN-2b` — it is now in §1a.** It is the only catalog table with
a user-reachable writer (the free-text movement-name box), and since `TEN-2b` that writer is
**household-scoped**: `findOrCreateMovementId` takes a `HouseholdScope` and resolves **global-first**,
so a name a household types lands in that household's own namespace and **is** deleted with the
household (`runbooks.md` step 11, which `TEN-2a` added for exactly this).

⚠️ **Two claims this section used to make are now false, and one residual replaces them.** It said
there was _"no household scoping"_ and that _"a movement name one household types survives that
household's deletion"_. Both are fixed for names typed **after** `TEN-2b`. ✅ **And the mechanism that
kept minting new ones is gone at `TEN-2c`** — migration `0017` dropped the non-partial
`movements_slug_unique`, so two households can each hold their own row for one slug and the resolver's
`23505` fallback, which handed the second household the first's row, is unreachable.
✅ **Closed at the fresh start (2026-11-26).** Step 5 deleted every global row that was not a catalog row,
and step 8's report read 0 on each R4 line and on the "modality but no CATALOG_MOVEMENTS slug" line:
every `household_id IS NULL` row is now one the project wrote. The paragraph below is the history.
⚠️ **What survived was the stock, not the flow, and `TEN-2c` did not touch it.** Three shapes still
outlive a deletion, now owned by `TEN-2c-1` and `TEN-2b-2`: a row more than one household references,
a pre-existing app-authored row nothing references, and a row whose only other referencer is a profile
with a NULL `household_id`. All three sit at `household_id IS NULL`, where global-first serves them to
**every** household — that is the **read** leak's residual, and `0017` only stops the set growing (via
`movements_global_row_has_pattern`). `runbooks.md` step 11 lists them; §4 and §8 carry the status and
the retention.

The row's unit and bodyweight flag still carry nothing from the typist — the writer only ever writes
`is_bodyweight: false` and no `unit_default`, which is **why** the resolver is global-first: a
household row would always be a strictly worse version of a curated one
(`packages/db/src/writers/movement-catalog.ts` → `findOrCreateMovement`).

## 2. Columns that exist and hold nothing

A reader can see the public schema, so the notice must account for these rather than let them be
discovered. **Three separate cases, deliberately not lumped together:**

✅ **`movements.household_id` was listed here by `TEN-2a` and `TEN-2b` removed it** — it holds values
now, so it belongs in §1a, not in a table of columns that hold nothing. (Its row cited
`apps/web/lib/movements-household-is-dark.test.ts`, which `TEN-2b` **deleted**: the deletion of that
test is the visible edit that says the column is live. Leaving the row would have left this file
pointing at a file that no longer exists.)

| Column                                                                           | Status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles.birthdate`                                                             | **Unowned and dead.** No writer, reader, UI or seed value anywhere outside the migration that created it. **The app never asks for a date of birth.** Minimisation says drop it — [tech-debt](../tech-debt.md).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `profiles.client_id`                                                             | **Written since `PROF-1` a-1w** — `PROF-1` a-0 added the column (migration `0020`), a-1w's `createProfile` is its writer. ⚠️ **It is written and matched on, never returned**: none of the create's **three** reads selects `client_id` — the two key lookups return `public_id`, the quota count returns the internal `id` — so no DTO, page, export or log carries the key. One value per athlete, set once at creation and never updated. ⚠️ **What the writer DID add, stated rather than implied:** a spent key is answered `refused`, and that answer is reachable by any signed-in member for a key held by any _other_ household — a cross-household **existence oracle** on `client_id` that did not exist while the column was dark. It is inert in practice and the reasons are the mitigation, so they are named: a v7 key carries ≥74 random bits, the key is never echoed, and a probe that MISSES costs the prober a slot against `MAX_HOUSEHOLD_ATHLETES` while only a probe that HITS is free. `packages/shared/src/profiles.ts` records the same thing beside `addAthleteSchema`. An opaque UUID the **device** chooses; app-minted ones are UUIDv7, so the first 48 bits are the device's clock at the moment the form was opened — a second timestamp beside `created_at`, offline-skewed, and **not** a device identifier (v7 carries no node id). The server does not verify the version (`uuidSchema` is `z.uuid()`). Never exported. ⚠️ **The `entries.client_id` wording was copied here and does not transfer.** "Device-linkable" is right for `entries` — many samples per device, and a clock offset measured against `created_at` across many rows is a known fingerprinting signal. Here there is **one sample per athlete**, and nothing persists the key on the device before v1.5, so there is no cross-session handle. Same column name, different exposure; the inherited word was the defect, not the entries row. |
| `prescriptions.client_id`                                                        | **New at FAM-1 4b; written since 6a-ii (`saveWorkout`), reachable from a screen since 7b-i (every action is registered).** An opaque UUID the **device** mints per item card, when the card is added (the **server** mints them for a copied workout and for a starter's copy, whose workout id it mints too); set exactly on template rows (a CHECK). ⚠️ **Not `profiles.client_id`'s exposure:** from 6a it IS returned to the household's own devices (the editor's draft names each item by it, plan D19), and one building session mints many, so it is many clock samples per device — closer to `entries.client_id`. Workout-scoped (`UNIQUE (workout_id, client_id)`), so it recreates no cross-household existence oracle. Never exported; never reclaimed (the key is non-partial). ✅ The notice's "Technical bits" sentence says "per exercise in a workout" since 7b-i, with a program's, a workout's and a copy's device-minted ids beside it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `profiles.archived_at`                                                           | 🔴 **MOVED OUT of this section at `PROF-1` b (2026-11-08) — it now has a writer** and is characterised in §1a, §4 and §8 instead. Left as a pointer rather than deleted, because a reader who knew it as an empty column needs to find where it went. ⚠️ **Not a second soft delete**: `deleted_at` hides, this means "not currently training".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `profiles.pin_hash`                                                              | **Reserved, and owned** — `PROF-1`, under [ADR 0006](../decisions/0006-household-addressing.md). Not debt; it has a destination.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `profiles.avatar`                                                                | **No writer, but a live read path** — it is in the profile DTO and rendered by `profile-tile.tsx`. A column that is already read will acquire a writer quietly, and what it would then hold is a picture of a child. Hence re-review trigger 3.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `households.synthetic`                                                           | **Reserved for `OBS-2`, and dark** (`BETA1-G1`, 2026-12-01): nothing reads or writes it, every row holds the default `false`, and `apps/web/lib/household-synthetic-is-dark.test.ts` fails any code that names it. `OBS-2` owes this row and §8 a retention line for a monitoring household in production.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `entry_set_quantities.origin_set` · `no_copy`                                    | **Added by `0033`, no writer** (`BETA1-G1` chunk 1 (a), 2026-12-09): every row holds NULL. `origin_set` wakes with the first copied quantity (G1b's weights; G1a copies reps only), `no_copy` with G1b's writer, each owing what re-review trigger 3 says. `value_origin` left this list at chunk 2a (2026-12-12), and `entry_sets.reps_origin_set` at chunk 2c (2026-12-22).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `entries.amended`                                                                | **Added by `0033`, written since 2w7 (2026-12-27)** (`BETA1-G1` chunk 1 (a), 2026-12-10; spec § Delta 7; board migrations-3): whether a logged set was amended since its ✓, TRUE or NULL, never FALSE (`entries_amended_check`). No time is kept: the replay reads only set-or-not. Change (`amendRow`) sets it, a Change to the same numbers included; NULL reads "not amended", and every set changed before 2w7 holds NULL; the revive clears it with NULL, and a replayed ✓ answers that the row changed since while it is TRUE. Set only on a logged set row, never on a weigh-in or practice entry: a writer that sets it on any other kind owes a re-read. The notice's "Technical bits" already names when a thing was last changed, so no new category; it does say a set was edited after its ✓, survives an un-tick and re-tick, and stores no actor. The row stays here as its characterisation, as `profiles.client_id`'s does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `program_assignment_weekdays`: `effective_to` and the two change ids             | **Added by `0035`, no writer** (`BETA1-G1` chunk 1 (b), 2026-12-12; spec K7, § Change ids): `effective_to`, `opened_by_change_id` and `closed_by_change_id` hold NULL on every row. `effective_from` is not listed: the migration backfilled it from the assignment's `active_from`, a date already held. The first writer is chunk 2w's Change days, which closes a weekday's period (`effective_to`) and stamps the rows it opens or closes with its request's id, a device-minted UUIDv7 that carries a clock reading of when the change was sent (nothing reads it). When it ships, this row and the §1a ⚠️ go, and re-review trigger 3 says what that PR owes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `workout_moves.moved_by`                                                         | **Kept, with no writer, by decision** (`BETA1-G1` chunk 2w 2w6; _maintainer, 2026-12-28_: nothing shows or reads who moved a workout, so holding it is not justified). `moveWorkout` leaves it NULL on every path and no login reaches it, so every row holds NULL. Its FK to `household_members` (`ON DELETE SET NULL`), its index and pre-flight (j) stay for the column and find nothing. Mutation 1161 fills it in `moveWorkout` and must go red; no check covers another writer. Its first writer owes §1a, §2, §4, §5, §6, §8 and the notice (trigger 3). Dropping the column (expand–contract) is owed a Tech-Debt (Beta 1) row, filed with this PR.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `admissions.public_id` · `invited_by_member_id`                                  | **Added by `0040`, no writer** (`JOIN-1` PR 1, 2026-12-30): every row holds NULL. PR 2's join clears the sender and its decline renews the id, but neither has a row to act on until something makes an invite. The first writer to fill them is `JOIN-1`'s PR 3, the invite's; what it owes is in re-review trigger 3. When it ships, this row and the §1a ⚠️ go.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `movements.cues` · `movements.video_url`                                         | **Free text with no writer anywhere** (`BETA1-G1`, 2026-12-01): no writer, seed or correction sets either, on a household's row or a global one; no DTO reads them. A writer that filled `cues` from a household's input would be a new free-text entry point (§3) and would need a line here and in §3 first.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `entries.notes` · `entries.value_text` · `day_readiness.note` · `supersets.note` | No input renders them. `entries.notes` is nonetheless **emitted in the CSV export** (the strength log, bodyweight and, since FAM-1 14b, the check-ins), so it is not inert; `entries.value_text` has no writer and is emitted in the check-ins file since 14b.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## 3. Free text — where unforeseen content enters

Free-text columns are where a notice stops being able to enumerate what is stored, so they are listed
separately. **The setup screen is a fifth (2w3, 2026-12-23):** `households.name`, trimmed, not empty, capped by
`householdNameSchema` at `HOUSEHOLD_NAME_MAX`. **Four were reached by the UI** before it (two until `PROF-1` a-r; the fourth, the program builder's, since FAM-1 7b-i); `feel` no longer is, since FAM-1 12f:

1. **`sessions.feel`** — "how it felt". **No page writes it any more** (re-read 2026-11-20): its one
   input was on the strength form (deleted in #725), and the action that wrote it went in #741. Rows
   written before keep it. The DAL wrapper that still accepted it (`logStrengthSession`) is deleted
   (LEGACY-1, 2026-11-21), and the writer below it with it (2026-11-26), so no code can write it.
2. **The movement-name box — historical** (re-read 2026-11-20). Its input was on the strength form
   (`strength-form.tsx`, deleted in #725), which wrote `entries.movement_name` **and** a `movements`
   row; no page does now, and the DAL that remained (`logStrengthSession`) and its writer are deleted
   (LEGACY-1, 2026-11-21 and 2026-11-26). Today a
   typed movement name comes only from the program builder's "+ New item", which writes a
   `movements` row in the household's own namespace. The stock below was deleted at the fresh start
   (2026-11-26). **This was
   the one that left the household**, and since TEN-1 1d that is measured rather
   than suspected. 🔴 **`TEN-2b` narrowed it from "global" to one named case.** The row is no longer
   global: it lands in the typing household's own namespace, it is deleted with that household, and a
   prescription in another household can no longer resolve it at all (`seedProgram` reads the global
   namespace only). ✅ **`TEN-2c` closed the shape that was still crossing:** migration `0017` dropped
   the non-partial `movements_slug_unique`, so the second household to type a name now gets its own row
   rather than the first's, and `db:verify` measures the consequence instead of asserting the old one —
   pre-flight (d) reads **ZERO** across `entries` **and** `prescriptions`, and step 11's
   `DELETE FROM movements` **completes** instead of aborting `23503`, both assertions inverted rather
   than retired. ✅ **The stock `TEN-2c` did not touch is gone too:** a name typed before `TEN-2b` sat
   at `household_id IS NULL`, where global-first served it to **every** household, until the fresh
   start's step 5 deleted every shared row that was not a catalog row (2026-11-26). §4 carries the status; `runbooks.md` step 11
   carries the operator's answer.

3. **`profiles.name`** — the athlete's own name, typed by an adult or the athlete, since `PROF-1` a-r
   made it **editable** at `/p/[id]/edit` (it was previously seed- or correction-written only, which
   is why this list said "two"). It validates through `athleteNameSchema`
   (`packages/shared/src/profiles.ts`), capped at `PROFILE_NAME_MAX = 40`, and it does **not** share
   `freeTextNoteSchema` — a name is collapsed and length-capped rather than treated as a note.
   🔴 **It stays inside the household.** Not exported (the CSV directory is `public_id`, never the
   name), not sent to Sentry — `app/p/profile-actions.ts` passes neither `formData` nor `headers`
   precisely because this field carries a minor's name.
   ⚠️ **A rename OVERWRITES; no history is kept** _(decided 2026-11-07)_. So the retention answer for
   a previous name is "none" — and the consequence is that a mis-correction cannot be undone from the
   app. Proportionate at two to five people choosing their own labels; it stops being so if names
   ever become identifying beyond the household (`ID-1`'s territory).

**A second way a typed name enters `movements`, a Server Action since 7a-ii, registered since 7b-i and on a screen since 7b-ii (the workout editor's item picker):** the program builder's "+ New item" (`newItem`, FAM-1 6a-iii-a). It validates through `newItemSchema` (`movementNameSchema`: `MOVEMENT_NAME_MAX`, at least one letter, no comma, line break or control character, and a name with a key), writes the `movements` row only, never an `entries.movement_name`, and stays inside the household like the strength form's row. **A third since `MOV-1`:** the rename screen's field (`renameHouseholdMovement`), under the same name rule, which overwrites `movements.name` and `slug` on the household's own row.

Of the first three, the first two validate through `freeTextNoteSchema` (`packages/shared/src/text.ts`), capped at
`FREE_TEXT_NOTE_MAX`; the third through `athleteNameSchema`. There is no content filter — whatever is
typed is stored. `feel` is **not** exported (no export query selects it; §6), and was wrongly listed
here as exported until FAM-1 14a corrected it. Every other free-text column in §1a is seed- or
correction-written only.

**The athlete is usually the one typing.** `docs/spec.md` — _"Real tool — hand it to them to log
everything they do in a day on a phone/iPad"_; `AGENTS.md` — _"the kids log on the gym floor"_.

4. **The program builder's texts, reachable since FAM-1 7b-i** (every builder action is registered
   once the program pages import `PROGRAM_ACTIONS`): `program_blocks.name` (and its `slug`, derived
   from it and re-derived on a rename); `block_day_workouts.label` (`SLOT_LABEL_MAX`), from the week
   editor and from Copy's label; and, through the registered actions, `workouts.name` and `description`, each item's `prescriptions.notes`
   (`FREE_TEXT_NOTE_MAX`), `rest_after` and `superset_label` (`SLOT_LABEL_MAX`), a template row's
   `target_reps` (`TARGET_REPS_MAX`; only ever a whole number, since 6a-ii's writer stores what
   `wholeReps` reads), and "+ New item" (above). `copyWorkout` (6a-iii-b) copies a workout's texts
   and writes `copied_from_program_name`, the source program's name frozen at copy time. Each is
   bounded by a length CHECK pinned to its shared const. Their copies on the log side,
   `sessions.workout_name` and `supersets.prescription_group`, are written by lane E's row writer
   (11b) from step 12c. **Of all of these, only `sessions.workout_name` is exported** (the strength
   log's `workout_name` column, since FAM-1 14a, once an athlete logs the workout); a movement name
   reaches the export only through a logged entry (§6). FAM-1 step 5's two tables hold **no free text
   and no unused column**, so they add nothing here.

## 4. Who can read it, today

🔴 **Added at `PROF-1` b (2026-11-08): `/settings` (Group settings; "Household settings" until #1124).** It lists **every** athlete
in the household — archived ones included — with name, kind, and whether they have logged anything.
Readable by **any** member, which is the same audience that could already open any athlete's page and
see the same name and kind on the picker tile; the predicate is identical
(`queries/household-profiles.ts` → `deleted_at IS NULL ∧ inHousehold(scope)`, role-blind). The only
datum new to that audience is "this athlete is archived" and a `hasHistory` boolean.

🔴 **Added at FAM-1 7b-i (2026-11-18): the Programs list and a program's page.** Any member sees
every program, the athletes on each as of today (on it now or starting later), each one's start
(`since`) and last day, and the program's **`candidates`**: every live, not archived athlete of the
household with all their current programs (the Put-on dialog's data, sent to the browser at 7b-i
though Put on opens only at step 15). An **adult athlete's** programs show to every member too
(`ID-1`: a role question, `household_members.role`, not an age one). Same audience as Home's picker,
which already shows every athlete; the start and last day are what is new to a screen. Both reads go
through `getHouseholdScope()` (`lib/dal/program/reads.ts`).

🔴 **Added at chunk 2w 2w10 (2026-12-27): a starter's copy.** It is an ordinary program, so the same
members read it as any other. `program_blocks.starter_slug` is read only by the program writers, to
recognise the household's own copy. No page or read carries it; a second copy's answer says only that the household has one, and which program it is.

**Added at `BETA1-G1` chunk 2w 2w5 (2026-12-25): the workouts Move day lists.** A program's page data now
holds, for each athlete on it, the workouts due from seven days ago to six days ahead, as Move day
lists them, **across every program that athlete is on**: workout and program name, day, whether it was
started and, once a move exists, the days it moved between and its reason. A past day's workout is listed
only when it was not started, so the list also says what was missed. The day page's data holds the same
for its athlete, with what was moved onto or off the day. Both are sent to the browser before Move day
opens, and since 2w6 (2026-12-28) Move day shows them. Same audience: any member can already open that athlete's day
page. `moved_by` is never selected, and an archived athlete's list is empty.

**Added at `BETA1-G1` chunk 2w 2w4 (2026-12-27): the weekdays each athlete trains a program on.** A
program's page data now holds, for each athlete on it, those weekdays (all seven until Change days,
2w9) and the day a change to them would apply from: today, their start day if later, or tomorrow once a
set of that program is logged today, so it also says that something was logged. It is sent to the browser
before Change days opens, and no screen shows it yet. Same audience.

**Added at FAM-1 15 PR 3 (2026-11-19): Home's athlete tiles.** Each live athlete's tile names the
programs they are on, with the day one that has not begun starts and "last day today" for one taken
off today. The same audience (any member) and the same scope, through `getProgramsByAthlete`
(`lib/dal/program/reads.ts` → lane P's `readProgramsByAthlete`). An archived athlete has no tile.

Stated as it is, not as it should be. Each of these is an open row, not a new defect:

| Fact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Owner                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ~~**One shared access code for the whole app**, no per-person identity for the **code**, and rotating it signs everybody out.~~ ✅ **CLOSED, both halves.** "No per-person revocation" closed at `AUTH-1` 1c-4 (2026-11-03) — removing someone's `household_members` row drops them to the no-household screen. The code itself is **deleted at `1d` (2026-11-05)**: signing in with your own account is the only way in, so access is per-person for the first time. ⚠️ What is NOT closed is one row below: a membership is held by a person, not an athlete, so one membership still opens every athlete in the household.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ✅ closed                                                                                                                                                          |
| ~~`listProfiles()` returns **every** profile in the database, with no household predicate.~~ **Closed by `TEN-1` (2026-10-08):** it runs a household-scoped picker query, proved in both directions against a real database.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `TEN-1` ✅                                                                                                                                                         |
| ~~The **export route** has no household predicate either.~~ **Closed by `TEN-1`:** the profile resolve and all four month reads are household-scoped. ✅ **The consequence CHANGED at `AUTH-1` 1c-4 (2026-11-03), and both halves of the reason this row used to give are now false:** the scope no longer resolves to "the single live household" — `getHouseholdScope()` reads the signed-in principal's `household_members` row — so the access code alone no longer downloads anything. It takes the code **and** a Clerk session **and** a live membership in that household. ⚠️ **Still open, by design:** any member of a household could export any athlete in it until 2026-11-19 (profile tiles are a UX switch, not a security boundary). ✅ **Since the FAM-1 export follow-up (PR B, the maintainer's Q1), only a household owner gets an export (every login a correction bound as owner, possibly more than one):** `buildExportEntries` refuses any other login before a month is read, and `isOwnerOf` on `loggedMonths` makes a scope cast past that check read zero months (`db:verify` + mutation 610; it reads no column, so the authority is the membership row's role). ⚠️ **Today every login is an owner:** both corrections that bind a login insert `owner`, and no path creates a `member`, so nobody's access has changed yet. Every member may still see every athlete's rows in the app, weigh-ins included (Q2). ✅ The shared-code half is **closed at `1d` (2026-11-05)** — an export now takes a Clerk session **and** a live membership, and nothing else. ✅ The zip is **rate-limited since 2026-11-19** (the FAM-1 export follow-up, [plan](../plans/fam-1-export-owner-only.md) PR A): 30 per 10 minutes per signed-in person, counted after the profile check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `AUTH-1`                                                                                                                                                           |
| ✅ **The READ leak's residual is CLOSED at the fresh start (2026-11-26):** step 5 deleted every global row that was not a catalog row, and step 8's R4 counts and its "modality but no CATALOG_MOVEMENTS slug" line read 0, so global-first serves only names the project wrote. The rest of this row is the history. 🔴 **`movements` is SCOPED as of `TEN-2b`, the cross-household DENIAL window is CLOSED as of `TEN-2c`, and the READ leak’s RESIDUAL WAS STILL OPEN — and, as of 2026-10-13, MEASURED EMPTY (0 rows; see the §4 re-read above).** `findOrCreateMovementId` takes a `HouseholdScope` and resolves **global-first**, so a name a household types lands in its own namespace and is deleted with the household. **Three of the four things this row used to claim are now false** and were corrected at `TEN-2b`: the write is scoped; a refused session’s row lands in the caller’s **own** namespace (garbage, not a cross-tenant write); and the other household’s Today card can no longer render it (`seedProgram` resolves the global namespace only, and **refuses** loudly instead). ✅ **`TEN-2c` (migration `0017`) dropped the non-partial `movements_slug_unique`**, so two households each hold their own row for one slug, the `23505` fallback is unreachable (it is deleted at `TEN-2d`), and the price `TEN-2b` measured is paid off: `db:verify` proves `runbooks.md` pre-flight (d) reads **ZERO** across `entries` **and** `prescriptions`, and that step 11’s `DELETE FROM movements` **completes** instead of aborting `23503` — both assertions inverted rather than retired. ⚠️ **Until the fresh start, NOT CLOSED:** every `movements` row already sitting at `household_id IS NULL` that is not a curated catalog row was still resolved by global-first for **every** household, and it carries the typing household’s free text. **`TEN-2c-1`** (the split backfill) closes that; **`TEN-2b-2`** removes the unreferenced ones; `0017` only stops the set growing, via `movements_global_row_has_pattern` (`NOT VALID` until `TEN-2d`). The size of the set is **measured, not assumed** — the report-only correction `movements-ownership-2026-10-11` (`pnpm --filter @mat-plan/db db:correct`) prints it as aggregate counts, never a `name` or a `slug`. See §3, §8. | ✅ closed (fresh start)                                                                                                                                            |
| **Profile tiles are a UX switch, not a security boundary** (`AGENTS.md`). An athlete who taps another athlete's tile reads that athlete's weigh-in history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | by design: the maintainer's Q2 (2026-11-19) makes any household member's view of weigh-ins in the app the rule, not a pre-auth gap; only the export is the owners' |
| The **maintainer** has direct database access and can read everything.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | inherent                                                                                                                                                           |

**A household's name (`households.name`)** has no reader in the app: no screen shows it, to its own members or anyone else (2w3, 2026-12-23). The maintainer can read it in the database.

**An invited adult's email address (`admissions.email`, chunk 2w 2w2)** is read by three things, and
no screen shows it. The home page's setup check (`getSetupEligibility`, live since 2w3) asks, on each load of `/p` by a
signed-in adult with no household, whether their verified address holds an unused, unexpired create admission; it
answers yes or no and returns no address. `setupHousehold` compares it with the signed-in adult's verified address (§7's
Clerk paragraph). The maintainer's admit correction reads it on the direct string and prints it
nowhere, with one exception: `--purge --show-due-addresses`, a dry run that lists the due addresses
to an interactive terminal only (it refuses in CI or a pipe), for the weekly check of the maintainer's invitation messages
(runbooks.md → "Purge expired admissions"). It lists the operator's own admissions, never an invite's address.
⚠️ `joinHousehold`, `declineInvite` and `usableInvitesFor` (`JOIN-1` PR 2) compare it with the signed-in adult's
verified address too, and the last returns the group's name and the sender's Clerk id to the server; nothing calls
any of the three yet.

**Three route groups are served without a session**, and none reads personal data. ⚠️ **As of
`AUTH-1` 1d that is the whole public set** — the fourth, `/gate`, is deleted, and `isUngatedPath`
(which was `/gate` ∪ `PUBLIC_PATHS` ∪ `PUBLIC_PATH_TREES`) no longer exists; the predicate is
`isPublicPath`. ⚠️ **This section said "two routes" and cited `access-gate.ts` → `PUBLIC_PATHS` until
2026-11-03, and both halves were wrong.** The constant lives in `lib/public-paths.ts`, and the public
set is `PUBLIC_PATHS` (`/`, `/privacy`) ∪ **`PUBLIC_PATH_TREES`** (the whole `/sign-in` subtree). `app/page.tsx` warns about this exact misreading, and it is how a correction
during `AUTH-1` 1c-3b came to assert that `/sign-in` was gated. The notice
([notice.md](./notice.md)) already said "three pages", so the published document was **ahead of its
own evidence** — which is the direction this pair must never run in.

✅ **Since 2026-11-18, `/` and `/privacy` load no Clerk code when opened directly.** Until then
`app/layout.tsx` rendered `<ClerkProvider dynamic>` around every route (measured against production on
2026-11-03: both pages carried `clerk.browser.js`), so a visitor who opened only the privacy notice
had their IP seen by Clerk and Cloudflare. The provider now renders from each non-public segment's
layout (`components/layout/clerk-root.tsx`), and `app/pages-need-a-session.test.ts` fails if a public
page or the root layout reaches Clerk ([plan](../plans/td-clerk-off-public-pages.md)). **Exact
scope, two edges:** a visitor who reaches a public page by a soft navigation from a signed-in page
already has clerk-js running; and `clerkMiddleware` still runs on every route, so a returning visitor
who is signed in is usually sent to Clerk's Frontend API to refresh their session when they open any page directly, `/` and `/privacy` included (the session token is short-lived, so this is the normal case for a signed-in visitor, not a lapsed one; Clerk receives the page URL as `redirect_url`). The
host, Vercel, sees every request regardless.

| Public route                                            | What it serves                                                                                                                                                                                                                                                                                                               | Reads                                                                                                                                                    |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                     | The public landing (`OSS-2`) — static copy.                                                                                                                                                                                                                                                                                  | No cookie, no database.                                                                                                                                  |
| `/privacy`                                              | **`PRIV-2`:** this repository's [notice.md](./notice.md), compiled into a committed data module (`lib/privacy/notice-content.ts`) by a script and rendered as semantic HTML. A drift test fails if the two disagree.                                                                                                         | No cookie, no database, **no request input** and no `fs`.                                                                                                |
| `/sign-in` (and its whole subtree, `PUBLIC_PATH_TREES`) | Clerk's prebuilt sign-in page, and **from `1d` the app's only door**. The subtree is public because OAuth lands on its children. ⚠️ The original reason recorded here — that the gate bounce did `url.search = ''` and would have destroyed Clerk's handshake parameters — is void with the bounce; the subtree rule is not. | No cookie, no database. **Clerk's code loads here**: it is the first page a visitor reaches that does (above). Tapping through then navigates to Google. |

`marked`, the markdown parser that script uses, is a **devDependency** — it runs only when a human
regenerates the module, so it reaches no runtime and is outside `audit:check`'s `--prod` scope. The
page's `metadata` **no longer carries `robots: noindex` — the notice is INDEXABLE from `AUTH-1` 1d
(2026-11-05)** _(maintainer)_. It carried it because the notice is an honest inventory of the beta's
weaknesses while the gate's brute-force limiter could fail open — and `1d` does not **arm** that
limiter, it **deletes** it along with the lock it protected, so the premise is dissolved rather than
satisfied. ⚠️ `noindex` never affected fetchability; removing it changes discoverability only.

The mechanism details behind these — which predicate is missing, which endpoints are unrate-limited,
the entropy of the committed seed ids — live in [tech-debt.md](../tech-debt.md) and the `SEC-6` row.
**They are deliberately not restated in the notice**, which is served unauthenticated: the notice tells
a parent the consequence, this file links the cause.

## 5. "Deleted" does not mean deleted

**One purge aside, there is no hard `DELETE` in the app or the DAL**: soft delete is the only delete, so a
soft-deleted row stays in the database indefinitely and a replacement coexists with it. The one purge
(`purgeScheduleHistory`, chunk 2w 2w6) deletes an athlete's `workout_moves` rows whose workout was moved
home and their soft-deleted `program_assignment_weekdays` rows, once either is older than 48 hours, at that
athlete's next Move day, Put on or Take off. ⚠️ With no later one of those, they stay. A purged row is in no
full copy.

✅ **No seeded household or athlete remains in production** after the fresh start (2026-11-26); the
paragraph below now describes only a database the old seed code reaches (a local or preview one).
🔴 **A household or athlete whose `public_id` is in `SEED_PUBLIC_IDS` is removed by neither of the two
removal procedures** (`runbooks.md` → "Delete a household", "Erase one athlete"): older seed code could
put it back. `CAT-3`'s fresh start (K7) removes the seeded household with everything in it; see
`runbooks.md` → "A household or athlete with a seed id (`OPS-2`)". This was the row behind the notice's
"cannot be erased one at a time yet", which the close-out removed (notice → "Deleting your data").
(`OPS-2` PR 1, 2026-11-18.)

**The fresh start's one-shot erasure** (`erase-seeded-household-2026-11-19`, `CAT-3` R0, built
2026-11-19, run in production at the fresh start, 2026-11-26) is that removal path. It hard-deletes the seeded household and every row in
it, hidden rows included, through the erasure core, once per seeded household found (it stays the
remedy if old seed code re-creates one), against production only, and only with the current total
its dry run printed. At step 0 the household takes each athlete's in-app export and is offered the
full copy, hidden rows included, or the go records that it declined. It deletes the household's `household_members` rows but **no sign-in
account**: the accounts step 7 binds are kept (K15); its dry run counts live and hidden memberships,
and an account whose only membership was hidden is decided at the go and recorded in the ledger. It prints counts
only. The notice's sentences changed at the fresh start's close-out.

**The standing household erasure** (`erase-household`, `PRIV-3` 2b, the runbook's steps 3–5) hard-deletes
one household on request through the same core. **Not every sign-in account goes with it**
(`PRIV-3` 2b-ii): before step 6 deletes any, `erasure-account-recheck` asks whether each still has a
live membership. When the household was the last one, it refuses instead, and step 6 deletes the
`here: live` accounts only if the refusal itself shows no other household, live or hidden, and no
live membership row for any of them _(maintainer, 2026-12-05)_. **Two kinds outlive the household:** an account that is a live member of another
household (it is that household's sign-in as well), and **the account of someone removed from the
household before it is erased** (`here: hidden`, as of the apply), which is never deleted by this procedure: that
person is not part of the request, and only they can ask for it to be deleted, never the household on
their behalf _(maintainer, 2026-12-04 and 2026-12-05)_.
The ledger records each as kept, with its reason. ⚠️ A removed member's hidden `household_members`
row in **another** household keeps its `clerk_user_id` after their account is deleted elsewhere
(from #654): that household's erasure removes it. Since `0037` (13+ PR 3, 2026-12-18) a hidden
membership row keeps the adult's 13+ statement as well (`audience_statement_version` and
`audience_statement_at`), until its household is erased: removing a member does not clear it.

**One typed name can outlive the household too** _(maintainer, 2026-12-05)_: when, through a fault in
the app, another household's log already uses one of its movements, the runbook's (d) repoint gives
that household its own copy (its `slug` and `name` are the only columns from typed text), or
repoints to that household's own movement of the same slug; the copy is kept as that household's
own. Before the repoint, that household's entries already store the name they were logged with
(`entries.movement_name`; a prescription has no name column), its monthly export already shows the
slug (`export-month.ts` joins the movement by id), and its workout editor reads the name of a
prescription's movement (`queries/program/workout.ts`), though its day page hides those rows. After
it, the copy can show the name in its app. Nothing in the procedure removes it. The repoint runs only
after the household re-confirms, and the copy stays if it cancels later (told beforehand; the
ledger's outcome is then `cancelled after the (d) repoint`). The household is told
before the repoint, at the re-confirm and at the close-out, and the ledger records whether a repoint
ran, never the name.

**The fresh start's step 5** (`delete-legacy-movements-2026-11-20`, `CAT-3` R1, built 2026-11-20, run
in production at the fresh start, 2026-11-26) hard-deletes the **old global movements**, never a household's own typed movements, which
it never selects. It removes the global rows that are not catalog rows, or carry a legacy seed
`public_id`, with their equipment and muscle rows, and refuses while any row anywhere still
references one, hidden rows included. ⚠️ **That is not only the seeded reference data:** any
unreferenced global row that is not curated goes too, and such a row may hold a name a household
typed before `TEN-2b` (the residual §4 and §8 name). The runbook's step 5 reads the report's "NOT
curated" count first, so the operator knows how many there are. No household's row is deleted or
changed by it, and it prints counts only. Not limited to production: on a local or preview database
the seed puts the rows back.

⚠️ **Updated 2026-11-13 (`V1-9b` B1-1b).** This paragraph said soft delete was "written in exactly
one place in the app tree (a committed data correction)". There are now **three** writers of
`entries.deleted_at`, and the distinction between them is what matters here:

| Writer                                                            | Reachable by                                                                                                                                                                                                                                                                                                                                          | Touches production?       |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `packages/db/scripts/corrections/registry.ts` (bodyweight de-dup) | an operator, deliberately, with a dry run                                                                                                                                                                                                                                                                                                             | **yes** — it has been run |
| `packages/db/src/writers/hide.ts` (`V1-9b`)                       | **the app, from V1-24 3b-bw**: a blank Save on a weigh-in clears it, and from 3b-life-a on a wrestling practice, through `writers/single-value.ts`. Clear this day (`clearDayAction`, B2-i: today only, any member) and Restore all (`restoreClearAction`, B1-2: today and yesterday) are on the day page since B2-ii; Beta 0 has no per-item Delete. | **yes, from 3b-bw**       |
| `apps/web/scripts/screenshot-ephemeral.ts`                        | a developer, against a throwaway database                                                                                                                                                                                                                                                                                                             | no                        |

⚠️ **Updated 2026-11-16 (V1-24 3b-bw).** The app now writes `deleted_at`: clearing a weigh-in on the
day page (Change, empty the field, Clear) **hides** that one row through `hideEntries`. The app does
not offer to restore it ([ADR 0008](../decisions/0008-deletion.md) Amendment 1: a blank-cleared
value is not offered for restore), nothing purges it, and nothing records who cleared it, so a
cleared weigh-in stays in the database, out of every reader (the day page, "Last time", the export),
until the household is deleted; the on-request full copy includes it (§6, `runbooks.md`). **From V1-24
3b-life-a a wrestling practice clears the same way** (`clearPractice`, the same core), with the same
reach. No column, processor or reader audience is new; the "Last time" hint reads the athlete's own
earlier live weigh-in, which their own page already shows on its day.

**Nothing stored, received or retained changed in B1-1b**: no column, no processor, no new reader
audience, and the month export is proved unchanged (restoring returns it deep-equal). The
behavioural rewrite of §1 and §5 — _the app now writes `deleted_at`_ — landed with **V1-24 3b-bw**,
the PR that made it reachable (the note above); the next caller is B2's Clear this day, and Beta 0 has no per-item Delete.

⚠️ **Correction (2026-10-18, [ADR 0008](../decisions/0008-deletion.md)):** this section previously said
_"every uniqueness arbiter is `WHERE deleted_at IS NULL`"_. That is wrong, and it was wrong when written.
**Fourteen were partial** on `deleted_at`, so a soft delete freed the **natural** key — `client_id`, the
weigh-in day, the quantity arity, every ordinal-within-parent. ⚠️ **`V1-9b` B0 (2026-11-12) took
`client_id` out of that list**, in all five remaining tables (seven since FAM-1 4a-i: `uq_program_blocks_household_client_id` and `uq_workouts_block_client_id` were non-partial from birth; eight since 4b's `uq_prescriptions_workout_client_id`; nine counting `uq_profiles_client_id`, below); see the dated note below. **The `public_id` UNIQUE on all fifteen
soft-deletable tables of that date is not** (`workouts` has one too since FAM-1 4a-i; `block_day_workouts` has
no `public_id` at all, because nothing outside the server addresses a week slot, and neither has `prescription_quantities` since FAM-1 4b, whose address is its prescription and slot), so a soft-deleted row **keeps its addressable id**; and `movements`' two
arbiters are partial on `household_id` instead. The rule is _"a soft delete frees the natural key and keeps
the public one"_, not _"it frees everything"_. Two consequences people were told the wrong version of:
un-deleting a row can **fail** where a live row took the freed slot, and a hidden profile is still
addressable, so restoring its export path needs no migration.

🔴 **`client_id` is no longer in the freed set at all, as of `V1-9b` B0 (2026-11-12).** All five
remaining arbiters — `sessions`, `supersets`, `entries`, `entry_sets`, `entry_set_quantities` — went
non-partial, so a hide frees a **slot** (an ordinal, a day, a position) and never an **offline
identity**. **Twenty-two** arbiters stay partial on `deleted_at`: superset order, weigh-in day, set ordinal,
quantity slot, readiness day, ramp week, block slug, prescription slot, target pair, and since FAM-1
4a-i the week's two slot keys (`uq_block_day_workouts_slot`, `uq_block_day_workouts_once_per_day`, so
restoring a hidden slot can fail where a live one took its place), and since FAM-1 4a-ii the three log-side
arbiters (one session per profile, day and workout; one superset per session and group; one row per
session, prescription and set; each partial on its link being set, so restoring a hidden one can fail
too), and since FAM-1 4b a template prescription's place in its workout (`uq_prescriptions_workout_idx`)
and a prescribed quantity's slot (`uq_prescription_quantities_prescription_slot`), restorable only
where nothing live took the place, and since V1-24 3b-0 the practice day (one live practice per
profile and day, so a cleared practice frees its day and restoring it can fail where a re-entry took
it), and since FAM-1 5 the four assignment keys (one live row per athlete, program and start; one OPEN
row per athlete and program; one OPEN program per place in the athlete's order; one live row per
assignment and weekday). ⚠️ **Taking an athlete off is not a soft delete**: it closes the row
(`active_to`), which stays as history; a program taken off before it started, or on its first day with
nothing logged (ADR 0007 Amendment 4), is soft-deleted, and
restoring a hidden assignment can fail where a live one took its start or place — and
`uq_household_members_clerk_user`, one live membership per Clerk account, which is a constraint
rather than a slot. ⚠️ **Counted off `0027_snapshot.json`, not off a plan** (superset order's predicate also gained `prescription_set IS NULL` at 0024) (ten at `0021`; the plan once said
nine because it predates the membership index); two further partial uniques key on `movements.household_id` rather
than `deleted_at` and are untouched by any of this.
**What a reader is owed, stated plainly:** a `client_id` can never be reused for a different row,
even after the first is purged — and the "un-deleting can fail" hazard below therefore **does not
apply to `client_id`** on any table. It still applies to the twenty-one slot arbiters above (every partial one but the membership index).

🔴 **Where it started: `PROF-1` a-0 (2026-11-06) built `uq_profiles_client_id` non-partial** — the
first in this database, and the precedent B0 generalised. So for `profiles`, and only
`profiles`, a soft delete does **not** free the natural key, and the "un-deleting can fail" hazard
above does not apply: the slot stays with the athlete who had it, and a retried "add" resolves to
that same athlete rather than minting a second one. ADR 0008 decision 3.4 is the reasoning; the other
fourteen are the shape it argues against, and `V1-9b`'s B0 re-predicates five of them. **The privacy
consequence is a retention one:** a `client_id` is never reclaimed, so the key outlives the athlete's
visibility — it is retained for the row's whole life, like `public_id`, not until deletion.

**This is a description of the code today, not the policy.** [ADR 0008](../decisions/0008-deletion.md)
decides that a per-item delete **hides, then purges at `N`**, and that a hidden row stays **restorable
until it is purged** — so once `V1-9b` and `PRIV-3` land, "stays indefinitely" stops being true and this
section is rewritten with them.

Also: soft-deleting a _profile_ hides it from the picker **and from the export route**, so its data
becomes un-exportable while remaining in the database. Get the export before anything is removed.
⚠️ The export filters soft-deleted rows at **seven** places (`packages/db/src/queries/export-month.ts` →
`strengthMonthRows`, `bodyweightMonthRows`, `checkinMonthRows`, `loggedMonths`), so this is **not** only a profile-level
hazard: once a per-item delete exists, every hidden entry is data we hold and the person cannot export.
ADR 0008 makes _"a hide must never remove the export path"_ a precondition on `V1-9b`.

Two paths actually remove rows: the household deletion in [runbooks.md](../runbooks.md) → "Delete a
household and everyone in it", and, since FAM-1 step 5, "Erase one athlete" (the athlete's profile and
every row that points at it; the household's programs stay). _(2026-11-18)_ A third removes less: "Remove
one program, workout or typed item on request" deletes one program the household built (its workouts,
items, targets, week and who was on it, hidden rows included), one workout, or one item the household
typed that no log names. The logs of athletes who trained on a removed program stay, with the text
frozen onto them when they were logged. It runs with no pause once the owner, told which athletes it affects, accepts; an adult
athlete affected is told first, cannot cancel, and is sent their own copy, and the removal waits until
they confirm it or 3 days pass; its restore branch is held 3
days, not 7 _(maintainer, 2026-11-18)_. A typed item that a log names is not removed, but on request, after consent, its name
is replaced on the item and on every one of the household's logs of it, whatever the spelling. The same
words typed into a note or a label on a log are not rewritten; finding them stops the rename and goes
to the maintainer. Program text the household wrote is its own to edit in the app, and is not searched.

## 6. Getting data out — and what the export omits

`GET /p/<profileId>/export` returns a zip, per athlete, per month, **to the household's owner only**
(since 2026-11-19; any other login gets the route's one `404`, and the export control is not shown to
it). The directory is the profile's
`public_id`, **never a name**, and **no CSV contains `profiles.name`**. The byte-level contract is
[csv-export-contract.md](../csv-export-contract.md), which owns it; only the privacy-relevant facts
are here.

**What it contains:** the strength log (date, session type, movement, sets, reps, load, prescribed,
notes, and since FAM-1 14a `workout_name`, the frozen name of a logged program row's workout),
bodyweight (date, weight, context, notes), and since FAM-1 14b the check-ins (date, activity, metric,
value, unit, notes: every live entry with no movement that is not a bodyweight reading, old check-in
rows included; a wake-up time is written as a time of day).

**What it does not contain — the notice must say this:**

- **The household's name** (`households.name`, typed at setup since 2w3). A full copy has it.
- **The name a movement was logged under** (`entries.movement_name`), once the household renames it: the
  export prints the item's current slug. A full copy has it.
- **Check-ins and life activities:** exported since FAM-1 14b (above). What is left out of that file:
  `event_at` (a UTC instant), `client_id`, `context`, `scheme`, `status` and `session_id`. A bodyweight
  reading never reaches it (`bodyweightEntry()`, the activity OR the metric).
- `day_readiness.gate_color` · `ramp_targets.target_value` · `sessions.feel` ·
  `profiles.routine_config` · `prescription_targets` (folded only into a derived `prescribed` string).
- **The program a household builds (FAM-1):** `workouts.name`, `description` and
  `copied_from_program_name`, `block_day_workouts.label`. No export reads them; FAM-1 14a exports only
  the workout name frozen on a logged session (`sessions.workout_name`, step 4a-ii).
- **Which starter a program copies (Beta 1 G1 chunk 1 (e)):** `program_blocks.starter_slug`. No export
  reads it. **Decided at 2w10 (2026-12-27), its first writer: it stays out**, as the programs a
  household builds do. The full copy on request has it.
- **A built program's items (FAM-1 4b):** `prescriptions.notes`, `rest_after`, `superset_label`,
  `superset_order`, and all of `prescription_quantities`. The one indirect path: from step 11b a
  target reaches the export only as rendered into `entries.prescribed_snapshot`, for rows actually
  logged; the instructions never do (plan D7). An unlogged program leaves only through the on-request
  full copy. **Decided (FAM-1 14a):** the export names a program only through
  `sessions.workout_name` and the rendered `prescribed` text on a logged row; `program_assignments`,
  `workouts.description` and item notes are not exported, and neither are an unlogged item's targets. The notice's "does not yet include" list names the programs a
  household builds.
- **A household's own item that no logged entry uses (FAM-1 6a-iii-a):** the export names a movement only through a logged entry, so an item made with "+ New item" and used only in a program, or not at all, reaches no file; the full copy on request has it.
- **Program membership (FAM-1 5):** `program_assignments` and `program_assignment_weekdays`. No export
  reads them. **Decided (FAM-1 14a):** the export does not name an athlete's programs; the notice's
  "does not yet include" list says so. The weekday rows' dates and Change days stamps (`0035`,
  `BETA1-G1` chunk 1 (b)) are not exported either; the full copy on request has them.
- **Soft-deleted ("hidden") rows.** Every export query filters `deleted_at IS NULL`, so a hidden entry
  is absent from the zip while still held in the database. **User-facing since V1-24 3b-bw:** a
  cleared weigh-in (and from 3b-life-a a cleared practice) leaves the export, and the app offers no restore for it, so the full copy on request
  (which includes hidden rows) is the household's only way to get it back. **A cleared day (V1-9b
  B2)** leaves the export too, but **Restore all** brings it back in the app while the day is today
  or yesterday, except an entry whose place has been taken since (it stays hidden and is not offered
  again) and an extra that would put the day over 70 (it stays hidden, and the banner goes on offering
  it); after that, the full copy is the way back
  ([ADR 0008](../decisions/0008-deletion.md), "a hide must never remove the export path").
- **How a logged number was entered, and the never-copy mark (Beta 1 G1, migration `0033`):**
  `entry_sets.reps_origin`, `reps_origin_set`, and `entry_set_quantities.value_origin`, `origin_set`,
  `no_copy`. No export reads them. **Decided at chunk 2a (2026-12-12), the first origin writer: the
  export does not carry the four origin columns.** The export is the family's training log, and an
  origin is a label the server derived about how a number was entered, not something anyone logged;
  it would add four columns to every strength row for no reader the families have asked for. **Decided
  again at chunk 2c (2026-12-22):** the day page now shows a copied set's origin ("as set 1"), which
  re-opened this. It stays out: the number itself is exported, and the label only says how it was entered. The
  notice's "What the export does not yet include" says so, and the full copy on request has them.
  G1b's writer decides for `no_copy`. `entries.amended` (also `0033`) is not exported
  either, as `updated_at` is not; the full copy on request has it.
- **Moves (Beta 1 G1, migration `0036`):** no export reads `workout_moves`. A move is a schedule
  fact, not a logged value (spec K6): the workout's log, on whatever day it was done, is exported as
  any other. The full copy on request has the moves.
- **Admissions (Beta 1 G1, migration `0034`):** no export reads `admissions`. It is about an
  invited adult's access, not anything logged, and it never leaves the server; a used row holds no
  email, only when it was used, the setup call's id, the household and an invite's public id.
- **An adult's 13+ statement (migration `0037`, 13+ PR 3):** no export reads it; the zip is an
  athlete's training log, and no membership column is in it. **The full copy on request carries an
  adult's own statement only**: its version id, that version's wording from
  `AUDIENCE_STATEMENT_WORDING`, and the time. An owner's household copy carries no other adult's;
  each adult asks for their own (runbooks.md → "Delete a household", step 1).
- A profile with readiness rows but no entries exports an **empty zip** (`loggedMonths` keys off
  `entries`).

So the export is **the portability answer for logged training, not a full copy.** A full copy is on
request from the maintainer.

## 7. Processors — who else receives anything

**This table is the single source of truth for the processor list.** `.github/SECURITY.md`,
[notice.md](./notice.md) and `.claude/agents/privacy-reviewer.md` all point here rather than keeping
their own copy, because two of those copies had already drifted when this was written (one omitted
Google, both omitted GitHub).

**The egress claim — rewritten at `AUTH-1` 1a, because the old one stops being true.** It used to read
"no data egress from the browser to any external host", on the strength of the CSP's
`connect-src 'self'`, `font-src 'self'`, `img-src 'self' blob: data:`. 1a ships `@clerk/nextjs` to
production, and Clerk's sign-in screen is a browser-side SDK: once an instance is configured, the
browser fetches `clerk.browser.js` and `ui.browser.js` from the instance's Frontend API host and talks
to that host for the whole sign-in exchange. So the honest statement is now in **two** parts:

1. **Today, with no Clerk instance configured, the old claim still holds exactly** — and as code, not
   as a promise: `apps/web/lib/clerk.ts:clerkIsConfigured()` is false without both keys, so
   `app/layout.tsx` renders no `<ClerkProvider>`, `proxy.ts` composes no `clerkMiddleware()`, **and the
   CSP is not widened at all**. `apps/web/e2e/theme.spec.ts` asserts the consequence directly: zero
   requests to any Clerk host from `/` or `/sign-in`.
2. **Once an instance is configured, there is exactly one external host the browser talks to**, and it
   is named by **exact origin** — derived from the publishable key, never a wildcard — in
   `connect-src`, alongside `img-src https://img.clerk.com` (OAuth provider logos). `proxy.test.ts`
   pins each one and asserts the policy contains no `*` and no scheme-wide `https:`/`http:` source.
   ⚠️ **A third source, `frame-src https://challenges.cloudflare.com` for Clerk's bot-protection
   widget, was REMOVED at `AUTH-1` 1d (2026-11-05)** — the production instance has that protection off
   (`captcha_enabled: false`), so the policy named an origin nothing renders. `proxy.test.ts` now
   asserts its absence in both states. One fewer host the browser may talk to. What
   leaves the browser is a sign-in exchange: Clerk sees the visitor's IP and browser on that screen,
   and the email address, name, profile picture and Google account identifier of whoever signs in (see the Google row below — the profile claims cannot be narrowed).
   Since 2026-12-23 (`JOIN-1`'s return path), a request the server sees as signed out, for a page on
   `SIGN_IN_RETURN_PATHS` (`apps/web/lib/sign-in-return.ts`; `/settings` when written), is sent to
   `/sign-in` with that page's path as `redirect_url`. Clerk's code on that screen reads it and returns
   the person there after sign-in; before this the destination was always the default, `/p`. It also
   reaches Clerk's servers: the sign-in request carries it (read on development, 2026-12-29). The value is a
   route name: each entry must be a protected page with no dynamic segment
   (`apps/web/lib/sign-in-return.test.ts`), so it never holds an id. **No training, bodyweight
   or athlete data is involved** — `/sign-in` reads none of it, by the same rule `/` and `/privacy`
   follow.

(Still not the same as "no external hosts allowed": `script-src` carries `'strict-dynamic'`, which
makes a host allowlist inoperative for scripts by design — which is also why 1a adds **no** host to
`script-src` and loads Clerk's script on the existing per-request nonce instead.)

⚠️ **`clerk-js` and `@clerk/ui` are fetched from Clerk's CDN at runtime, so they are outside
`pnpm-lock.yaml` and outside the `audit:check` gate** — the one third-party code path in this app that
no supply-chain check in CI can see. [tech-debt.md](../tech-debt.md) carries the row.

| Processor     | Wired?                                  | Region                                                                                                                                                                                                                                                                          | Agreement / transfer         | What it receives                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Neon**      | yes                                     | Prod: AWS `us-east-1`. Preview (seed-only, [OPS-1](../plans/ops-1-preview-isolation.md)): `us-east-2`, ⚠️ a mismatch, to be recreated in `us-east-1` before the Pilot load test _(maintainer, 2026-11-16)_. Fixed at creation; a move is a new project.                         | ⏳ Not recorded (see below). | **Everything** — it is the database. Pooled at runtime (`packages/db/src/client.ts`), unpooled for migrations.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Vercel**    | yes                                     | Functions pinned to `iad1` (US East) by `apps/web/vercel.json` (`SCALE-2`), beside Neon. **Confirmed:** the project dashboard's Function Regions lists `iad1` only, shown as Overridden; the only override in the tree is this pin (the maintainer's console read, 2026-11-16). | ⏳ Not recorded (see below). | **The server that runs the app.** Every request and **every value entered** is handled inside a Vercel function. Separately it retains platform logs with IP, time and URL path — and `/p/<profileId>` puts a profile id in that path.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **GitHub**    | yes, **two roles**                      | Not read (outside `SCALE-2`).                                                                                                                                                                                                                                                   | ⏳ Not recorded (see below). | (a) the **public repository** — source, fixtures, plans, and screenshot images on the `screenshots` branch; (b) **GitHub Actions holds the production database credential** (`PROD_DATABASE_URL_UNPOOLED` since `OPS-2` PR 1, passed to the scripts as `DATABASE_URL_UNPOOLED`; `.github/workflows/migrate.yml`) and connects to the live database on every merge to `main`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Sentry**    | yes, **server only**                    | **US:** the organisation's Data Storage Region reads United States (the maintainer's console read, 2026-11-16).                                                                                                                                                                 | ⏳ Not recorded (see below). | Server and edge errors. **No client SDK is shipped**, so no visitor IP and no browser data. `dataCollection` is set off field by field (`apps/web/lib/sentry-scrub.ts`), `tracesSampleRate: 0`, no Session Replay, source maps off, build telemetry off.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Upstash**   | yes, mutations and the zip export       | AWS `us-east-1`, prod and preview _(maintainer, 2026-11-16)_.                                                                                                                                                                                                                   | ⏳ Not recorded (see below). | ✅ **No IP address, as of `AUTH-1` 1d (2026-11-05) — the first entry in this log recording a REDUCTION in what a processor receives.** The key `mat-plan:gate:<ip>` is gone with the gate: it was the app's only IP-keyed limiter, and it existed solely to bound guesses at the shared code. What remains is the signed-in person's Clerk user id, under three keyspaces: `mat-plan:mutate:<userId>` on every mutating Server Action — 120 / 5 minutes (`lib/rate-limit.ts` → `MUTATION_RATE_LIMIT`), live since `1c-3b`; `mat-plan:row-write:<userId>` on the day page's row writes — 600 / 5 minutes (`ROW_WRITE_RATE_LIMIT`, FAM-1 step 0b, missing from this row until 2026-11-19); and `mat-plan:export:<userId>` on each zip export — 30 / 10 minutes (`EXPORT_RATE_LIMIT`, the FAM-1 export follow-up, 2026-11-19). The export key adds one fact about the same person: that they downloaded an export, and roughly when, inside the window. No profile id, household id or name is in any key. ⚠️ **Not purely a reduction in sensitivity:** an IP is about a connection, a Clerk id is about a PERSON and is stable across devices and sessions. What changed is that Upstash now receives ONE identifier instead of two, and never an unauthenticated visitor's. It carries no name, no email and no household. ⏳ Upstash's retention for a sliding-window key is a console read still owed. No training data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Clerk**     | yes, at sign-in; **waitlist is closed** | US only; Clerk offers no region choice (Clerk's docs, read 2026-11-16; not an instance read).                                                                                                                                                                                   | ⏳ Not recorded (see below). | **Runs the sign-in screen.** `@clerk/nextjs` is a direct dependency of `apps/web` from `AUTH-1` 1a and is deployed, so Clerk is a processor. 🔴 **Sign-in IS switched on from `AUTH-1` 1c-3b** — all twelve entry points require a session, so every person who reaches the app has a Clerk user record and sign-in logs. Clerk holds the email address, the Google account identifier, **the name and profile-picture URL Google's basic scopes return** (see the Google row — they cannot be narrowed) and the sign-in sessions, and sees the visitor's IP and browser **on the sign-in screen and on every page once signed in**; since 2026-11-18 not on `/` or `/privacy` opened directly (§4). **Never training or bodyweight data.** Its **telemetry** collector and its **keyless** auto-provisioning are pinned off in `next.config.ts`, so neither sends anything. 🔴 **AND, from the waitlist (2026-11-05), the EMAIL ADDRESS OF A PERSON WITH NO ACCOUNT.** Until December 2026 the mode was `Waitlist` (now `Invite-only`, 2026-12-14 re-read); the sign-in screen displayed "Join waitlist", leading to Clerk's hosted page, on a sub-domain of this app's domain, carrying **no link to the notice**. Every other identifier in this row belongs to someone who signed in; this one belongs to a stranger who did not, and who disclosed it on a page that discloses nothing back. ⏳ Its retention is Clerk's setting and is **not read back** — the notice may carry no ⏳, so this is where that gap lives. ⏳ Retention is a console read owed on the instance — [runbooks.md](../runbooks.md). 🔴 **From 2w1 the server also READS from Clerk at setup**: one field, the adult's verified primary email address (see below).                                                                                                                                                                                                                                       |
| **Google**    | yes, at sign-in                         | Google's global infrastructure; no choice.                                                                                                                                                                                                                                      | ⏳ Not recorded (see below). | 🔴 **Wired from `AUTH-1` 1c-3b, and this cell read _"not wired · Planned by 1c"_ until 2026-11-03** — the Clerk row beside it was corrected when 1c-3b shipped and this one was missed, so the notice derived from this table told people Google was _"not yet"_ while they were signing in through it. Google is told that someone signed in to this app, and gives Clerk the claims below. ⚠️ **It is the only sign-in strategy** (verified on the production instance 2026-10-29, [runbooks.md](../runbooks.md)), so this is not conditional on a choice the person makes. 🔴 **The scope box is ANSWERED (2026-10-26) and the answer went against the earlier wording.** The production instance's custom credentials carry `openid`, `https://www.googleapis.com/auth/userinfo.email` and `https://www.googleapis.com/auth/userinfo.profile`, and **`userinfo.profile` cannot be removed** — it is part of Google's basic sign-in set, so `name` and `picture` arrive in the ID token whatever this app wants. ⚠️ **Received is not stored:** Clerk holds them; this app uses neither and persists neither (from 2w1, 2026-12-16, both arrive in the server inside Clerk's `getUser` answer at setup and are dropped there: "Clerk, read at setup" below), no athlete's record contains them, and **nothing may ever write `profiles.avatar`** (§2 flags that column — what it would hold is a picture of a child). `notice.md`'s old _"no photos"_ line was therefore too narrow and was rewritten to say so plainly rather than keep a claim that is false at the token. **Fonts do not reach Google at runtime** — `next/font/google` self-hosts at build, and `font-src 'self'` would block a runtime fetch.                                                                                                                                                                                                                                                                  |
| **Gmail**     | no: the maintainer, by hand             | ⏳ Not read.                                                                                                                                                                                                                                                                    | ⏳ Not recorded (see below). | 🔴 **A store of households' messages, from `BETA1-G1` (spec O4, O5; recorded 2026-12-11).** The mailbox at the address notice.md gives under "Asking for anything" is a Gmail account, so Google holds it. Households write there for feedback and to ask for a deletion (M5); the maintainer's invitation messages and a deletion's day-0 messages to the other owners (a household's, or an owner's request about any one athlete: a profile link, never a name) and, for an owner's request about the whole household or an athlete 18 or older, to each such adult at their sign-in address, are there too, as is the exchange in which the asking owner says whose each adult profile is (profile links, sign-in addresses, no name asked for; deleted with the confirmation thread), and a deletion's confirmation thread lives there (it records that a household asked to be deleted); a message can name an athlete or carry logged values, and a full copy on request is emailed from it. The emails about removing an adult from a group (`MEMBER-1`; none yet) are there too, and go with that removal's ledger entry, or at once if the request is refused or withdrawn. Filed by hand and read only by the maintainer; nothing in the app or CI touches it. Kept while the household is in the beta, deleted when it ends or they leave _(maintainer, 2026-12-01)_; a deletion's copies go on its apply day (a full copy is sent as its own message, never on the confirmation thread), and the rest of the confirmation thread once the held branch is deleted (runbooks.md → "Leaving" step 1; Delete a household step 7; Erase one athlete step 6), or at once, the emailed full copy included, at the cancel, the withdrawal or the lapse of a request cancelled, objected to and then withdrawn, or lapsed (The deletion ledger → Retention; maintainer 2026-12-17); an invitee who never set up, at the weekly purge (runbooks.md → Purge expired admissions); §8. |
| **Anthropic** | CI only, conditional                    | Not read (outside `SCALE-2`).                                                                                                                                                                                                                                                   | ⏳ Not recorded (see below). | A pull request's head and diff, **only if `CLAUDE_CODE_OAUTH_TOKEN` is configured** (`.github/workflows/claude-review.yml`); it is currently dormant by choice. Repository content — never the production database.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Clerk, at an invitation (`BETA1-G1` O4, recorded 2026-12-11 with chunk 1 (d)).** An invitation is created at Clerk for an invitee's email **before that person has any account**: by the maintainer-run admit correction (chunk 2w 2w2; Clerk's dashboard before it), which asks Clerk's Backend API first and writes the admission (§1a) only once Clerk's answer allows it (spec K13). It sends Clerk the email and nothing else, a category Clerk already holds for a dashboard
invite, so no new processor. So Clerk holds an invitee's address from the invitation, whether or not they ever sign in.
⏳ How long Clerk keeps a pending, revoked or accepted invitation is Clerk's setting and is **not read back**; a household
erasure, a removal before setup and the weekly purge each **delete** the address's invitations, whatever their status
(`admit --remove` and `--purge`; runbooks.md → "Admit a family"), so for an address the correction holds an admission for, none is left at Clerk revoked with the address on it. An invitation left by a run that stopped between the send and the write (it holds no admission) is not deleted by the purge: the purge counts it as **stranded** while it is pending (14 days; once expired it is neither counted nor deleted, a filed gap), and `admit --remove` deletes it for that address.
What Clerk returns to the correction are whole records: each matching user, with all its addresses, and each invitation. The correction keeps, in memory for the run only, an account's primary address and whether it is verified, and an invitation's id, address, status and creation time; it stores none of them and prints none.
The admit correction is what makes Clerk send the invitation email: to the address, with no metadata on the invitation.

**Clerk, read at setup (`BETA1-G1` chunk 2w, 2w1, 2026-12-16).** The app now READS from Clerk, not
only signs in through it: for a signed-in adult with no household, the server asks Clerk's Backend API
for their user record (`getUser`) and keeps one field, their **verified primary email address**,
which it compares with their admission (`apps/web/lib/dal/setup/setup.ts` → `projectClerkUser`). The
whole record is received inside a Vercel function, each time a signed-in adult with no live household
opens the app; the rest of it (every other address, the name, the picture, the Google account) never
leaves that function. It is never read for a member or for a replay of a completed setup, it is never logged, and it is never
sent to Sentry: a failed read reports one fixed word, and the scrubber masks a Clerk user id and an
email-shaped string. A refused setup reports its outcome word (`no_admission`, `admission_expired`,
`admission_used`) to Sentry as an `info` event with the time, and nothing that names the person. Nothing new is sent to Clerk. Its caller is the home page `/p`, since 2w3 (2026-12-23): once per load for a signed-in adult with no household, and once when they press Create.

**Region and agreement (`SCALE-2`, 2026-11-16).** "Region" means where the data is stored and
where the app's functions run; Vercel's edge network and Clerk's CDN are in front of both and are not
pinned. Neon, Upstash, Clerk and Sentry store their data in the US, and Vercel functions run in
`iad1` (confirmed in the dashboard 2026-11-16); in production the functions, the database and the
rate limiter are in one AWS region (US East). **This file does not claim that no data leaves the US:**
Google's region is not selectable for sign-in, and was not read for Gmail; GitHub's and Anthropic's were not read; and for Vercel, the edge
network, where its platform logs are stored and where the proxy (`apps/web/proxy.ts`) runs were not
read.
Nothing restricts where a user is, and until it closed (2026-12) the waitlist was open to anyone. ⏳ **Whether each vendor offers an agreement, which version applies and whether it
was accepted is not recorded for any row.** The owed reads are boxes in
[runbooks.md](../runbooks.md) → "The dashboard half". A user outside the US (for example, in the
UK) would also need a transfer mechanism on each row; that is not planned yet.

**Sentry is deliberately the thin case.** The scrubber strips cookies, denied headers, request bodies,
query strings, Server-Action form data, stack-frame variables, everything after a `params:` line
(the SEC-3 fix), and a database error's `detail` (the row a CHECK or UNIQUE rejected, which can hold
household text: added before FAM-1's first free-text length CHECKs could be hit). The honest claim is **"designed and tested to carry no personal data", not "cannot"**
— an unexpected string in an error message is still possible.

**An owner-only act refused is one event with no id** (PROF-1 b; the export since 2026-11-19):
`reportAuthorityRefusal` sends `athlete authority refused` with two tags, `authority_outcome:
owner_only` and the act (`archive_profile`, `export_profile`, and since `GROUP-1` PR 1 `rename_household`, whose event carries
neither the old name nor the new), and nothing else: no athlete, household
or account id. It is capped once per account per act, in process memory (§8).
**A dead rate limiter is one event with no id** (2026-11-19): `rate limiter unavailable`, tagged
`rate_limit_outcome: limiter_unavailable` and `limiter: mutation` or `export`, once per server process
per limiter family (`apps/web/lib/rate-limit.ts` → `reportLimiterUnavailable`), with a fixed fingerprint per family. No user, profile or household
id, and no count.

**One identifier is sent to Sentry on purpose: the public id in a scope-miss event.** When a
signed-in request asks for an id and the scoped read finds nothing for it,
`apps/web/lib/dal/household.ts` → `reportScopeMiss` sends one event carrying that **public id** (the random id already in the URL or
the request the caller sent), a fixed word for its kind, a fixed word for the action, and the
outcome. It has carried an **athlete's** public id since TEN-1 (ADR 0006, obligation 3); **since
FAM-1 contract change C11 it also carries a program's, a workout's or a prescription's**, under the
same rule _(maintainer's decision, 2026-11-16)_, and since `MOV-1` a **movement's**, when a rename asks
for one the household does not have (`reportOwnItemMiss`; neither name is sent). It never carries a name, a logged value, either
household's id, the requester's account id or an internal id, and it is sent only on a miss, so an
id reaches Sentry only when a request for it was refused. **That includes an id of the household's
own that the page does not serve**: a stale link to a program since removed, or an item asked for
an athlete who is not on its program, sends that id at `info` with the outcome `unknown_resource`. Since FAM-1 7a-i, `apps/web/lib/dal/program/report-miss.ts` sends a program or a
workout id: after a rename, a save or the workout editor's read finds nothing, it checks the program
and then the workout against the household and sends at most one event. Since 7a-ii, a week save
checks its program, then each distinct workout it names (every one, checked against one read of the program's live workout ids, 6c-ii), and a copy checks the target
program, then the source workout against the household as a whole; still one event at most. Since 7b-ii a workout is checked against the household as a whole for every one of these, so a workout of ANOTHER of the household's programs (`/programs/A/workouts/<B's>`, a `not_found` all the same) sends nothing: both ids are the household's own. The workout pages (7b-ii) report through the same two reads: the editor's (`getWorkoutDraft`) and the program's entry (`getProgramEntry`, a program id the household does not have, once per request). Since 7b-i, a program page whose id is a uuid the household does not have
(`getProgramView`) sends that program's id, once per request (`cache()`); a non-uuid id sends
nothing, and the Programs list names no id, so it sends nothing either. "How to"
(`app/programs/how-to/[optionId]/route.ts`, 7b PR 1) reports no miss at all: every miss answers the
same 404, and the option id reaches Sentry only as the request path, masked to `:id` (below). Since 12b,
`apps/web/lib/dal/day/report-miss.ts` sends a workout or a prescription id: only when a ✓ is refused
`not_found`, it checks the workout and then the prescription and sends at most one event. Since step 15, a refused Put on or Take off (`reportAssignMiss`) sends the program's id, or the first athlete id the household does not have. Since 15c PR 2, a refused Program order sends the athlete's id on `not_found` (`reportAthleteMiss`), or on `invalid` the first program id that is not one of the household's live programs (`reportOrderProgramMiss`); a stale list of its own programs sends nothing. Still one event at most. Retention is Sentry's, in
§8. The alert
that reads it is in [runbooks.md](../runbooks.md) → "A cross-household scope miss".

**Every other Sentry event has public ids masked** (2026-11-16). An athlete's pages put their
public id in the URL path (`/p/<id>`), and the SDK copied it onto each event: the request URL, the
transaction name and Next's `contexts.nextjs.request_path`. Exception messages could carry a row's
`client_id` too. `apps/web/lib/sentry-scrub.ts` now replaces every UUID in every string it scrubs
with `:id`, so an ordinary error report keeps only the route's shape (`/p/:id`). Before this, every
error report from an athlete's page carried their id. The day page's `?d=` query was never sent: the
SDK strips queries, and the scrubber now cuts them too, as a precaution. The scope-miss event above is
the one exception: its id in `contexts.scope_miss.resource` is put back after the masking, on
purpose, and only when it is a well-formed UUID.

**One thing the code does not guarantee:** TLS. `client.ts` **upgrades** an `sslmode` that is already
present to `verify-full`, and explicitly does not invent one if absent; nothing validates that
`DATABASE_URL` carries it. Whether production is `verify-full` is an environment fact to confirm, not a
code guarantee — it is on the operator checklist in [runbooks.md](../runbooks.md).

## 8. Retention — and the three windows that are not knowable from here

**The household's name (`households.name`, typed at setup since 2w3)** is kept until the household is erased. No screen edits it;
a rename by hand overwrites it and keeps no earlier name.

**Program membership (`program_assignments`, FAM-1 5)** is kept as history: taking an athlete off closes
the row and keeps it, and taking them off then putting them back on a later day leaves the closed row and a new one (back on the same day reopens the row, Amendment 4).
Both are kept until the athlete is erased, the household deleted, or the program removed on request (runbooks.md, "Remove one program"); nothing purges them.

**A built program's items (`prescriptions.notes`, `rest_after`, `superset_label`, and
`prescription_quantities`, FAM-1 4b) are household-scoped, and are NOT removed with one athlete.**
They have no profile column: an instruction or a target written for one athlete survives that athlete's
erasure, as `workouts.name` and `description` and a week slot's `label` already do. The runbook's "Erase one athlete" asks the
household, before the cooling-off, about each program only that athlete was ever on (the dry run's
programs list), and removes it too if they say so: since `PRIV-3` 3b-ii, by `remove-programs`, right
after the athlete's erasure (step 5a), whoever asked. If another athlete starts on it or logs against
it in between, it is not removed and the household is asked again. They go with the household
(runbook steps 8a, 9).

**A copied workout (`copyWorkout`, FAM-1 6a-iii-b) is another place an athlete's instructions and loads live.** A copy is an independent, household-owned set of rows: the source's name and description, every live item's notes, rest note, superset label and reps, and every prescribed quantity (a load, once the program is assigned to one athlete), plus the source program's name frozen in `copied_from_program_name` (which can be "<child>'s program"). Erasing one athlete does not remove a copy: it belongs to the program it was copied into. ✅ **Since PRIV-3 (#561)** the "Erase one athlete" REPORT lists, for each program only that athlete was on, its workouts copied into other programs (part 2), and the household chooses: keep, remove the source and keep the copy, or remove both (which removes the whole program the copy is in, under the same other-athlete check). Since `PRIV-3` 3b-ii a "remove" answer for the source program is run by `remove-programs` right after the erasure, which keeps a copy in the household's other programs (its link cleared, `copied_from_program_name` left) and lists it, so the household chooses keep, clear the name, or remove for each; a "remove" for a copy does not wait: the athlete is erased, and the copy is removed afterwards through "Remove one program, workout or typed item on request". Part 2 stays a read-only hand query, and lists only copies in the same household's programs (a copy in another household's is counted, never identified). Since `PRIV-3` 3c-ii, removing one workout (`remove-workout`) keeps every copy of it in the household's programs the same way, its link cleared and `copied_from_program_name` left (the name of the program the workout was copied from, which stays), and counts them for the household's answer; a copy in another household refuses the removal (`held: maintainer`). Since 7a-ii a Server Action calls `copyWorkout`, and since 7b-i the program page's Copy reaches it. ✅ **Since 7a-ii the notice says so** (`notice.md`, "Before anything is removed we ask you about three things"): a copied workout is asked about too, a kept copy keeps the instructions, the targets and the source program's name, and removing it removes the program it was copied into, only when no other athlete trained on that program. The same sentence now names the household's typed movements, which PRIV-3's report part 3 asks about.

**A household's own item (`movements` with `household_id`, written by the strength form and by "+ New item", a Server Action since 7a-ii, registered since 7b-i, on a screen since 7b-ii) is NOT removed with one athlete either.** It has no profile column. Erasing an athlete hard-deletes their entries, and the item stays: since 6a-iii-a the picker lists it whether or not anything uses it, so a label written about one child ("<child>'s knee band") is still listed after that child's erasure. It goes with the household (runbook step 11, a hard delete). ✅ **Since PRIV-3 (#561)** the "Erase one athlete" REPORT lists them (part 3): the household's own items nothing would reference once the athlete is gone, to keep or remove. The app cannot remove an item, so a removal is a correction; since `PRIV-3` 3-ii it does not hold the athlete's erasure, and is its own request ("Remove one program, workout or typed item on request") after it. An in-place edit overwrites with no history. **What a save hides instead, and keeps until the household is deleted** (since 6a-ii; nothing purges): under plan D19 a **removed** card's row and a **swapped** item's replaced row keep their instructions, rest note, superset label, reps, `client_id` and quantities (a prescribed load among them); a target **cleared** from a kept card is hidden with its value, and re-adding one writes a new row, so hidden targets accumulate; a workout saved **empty** hides every card. A hidden card's id is refused by the next save, so nothing in the app can show, restore, export or erase these rows. ✅ Since 7b-i the notice names them, in "Programs you build yourself": a removed or swapped exercise, a cleared target and a workout saved empty, hidden, not erased.

**What a week save hides** (`block_day_workouts`, since 6b; nothing purges): a slot taken off a day, or moved to another day, is hidden with its label, and putting the workout back on that day writes a new row, so hidden labels accumulate. No id of a slot leaves the server, so nothing in the app can show, restore, export or erase a hidden one; they go with the household (runbook step 9a) or with a program or workout removed, at "Erase one athlete" or on request ("Remove one program"). A relabel overwrites in place, with no history. ✅ Since 7b-i the notice names it too, in the same place: a workout taken off a day or moved, with its label.

**A session's workout name (`sessions.workout_name`, FAM-1 4a-ii)** is frozen at log time, so a rename never
rewrites history. It is kept for the **session's** lifetime and goes with the session (household
delete step 5; "Erase one athlete" step 4, with the athlete's sessions); it **outlives** the workout's rename,
hide and purge, whose `ON DELETE SET NULL` clears only the id. A session of another household naming
this household's workout must be refused by step 11b's writer (owed, with a boundary test; no session
writer names a workout before 11b) and is flagged by the delete's pre-flight (f).

**A copied workout's source program name (`workouts.copied_from_program_name`, FAM-1 4a-i)** is frozen
at copy time, by design ("Copied from Family program · 14 Nov" must not change when the source is
renamed). So it **outlives** the source program's rename, hide and purge: ADR 0007 Amendment 2 §8
sets the copy's pointer to NULL and keeps the name. Within one household that is the household's own
text. A copy across households is refused twice: by `copyWorkout` (both its lookups go through `liveTemplateBlockIn`) and by `insertWorkoutOwnedBy`'s `copiedFrom` guard (mutation 49; `verify/program.ts` → "household B copying A's workout is not_found"); the household delete's pre-flight (e) flags one
before the delete, because the copy would keep the deleted household's typed name.

🔴 **A prescribed load, once logged against (`entries.prescribed_snapshot`, written since `V1-22`
chunk 2)** — kept for the **entry's** lifetime: a soft-deleted entry hides it, and household
deletion removes it with the entry, so no new deletion step is owed. ⚠️ **It survives any later
edit, soft-delete or supersession of the prescription itself**, which is deliberate — the export
must not change under the reader — but it means a value the household could previously make
disappear by editing the program is now fixed at the moment the set was logged. `''` is a real
stored value (an open prescription renders empty) and NULL means "never snapshotted"; the two are
distinguishable on purpose. ⚠️ **Forward note:** chunk 3's one-time backfill writes `''` for rows it
cannot match (spec R1, upheld 2026-11-11), which makes an already-adult athlete's historical
`prescribed` permanently empty — reversible today, not after the backfill. The ordering that keeps
that harmless is recorded in `docs/features/programming.md` invariant 8: **the backfill runs before
`kind` ever becomes editable.**

🔴 **An archive date (`profiles.archived_at`, written since `PROF-1` b)** — kept until the athlete is
**restored**, which sets it back to `NULL`, or until the household is deleted. ⚠️ **No archive/restore
HISTORY is kept:** the column holds one timestamp, `COALESCE` keeps the FIRST archive date across
replays, and a restore erases it — so the database cannot answer "how many times was this child
archived" or "when were they archived before". That is a deliberate property of a single nullable
column, not an omission, and it is what makes the notice's _"kept in full until you restore them"_
the whole retention statement.

| What                                                                              | Kept for                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Training data                                                                     | While the household uses the app; deleted on request, plus one sweep when the beta ends                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| An item the household "deletes"                                                   | ⚠️ **Hidden, not erased** — until the whole household is deleted, the athlete it belongs to is erased, or the program or workout it belongs to is removed on request (runbooks.md, "Remove one program"). Nothing purges it. (§5)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **An athlete's PREVIOUS name, after a rename**                                    | 🔴 **Not kept at all** — `PROF-1` a-r (2026-11-07). The `UPDATE` overwrites; there is no `profile_name_history` table, no `previous_name` column and no audit row, by decision _(maintainer, 2026-11-07)_. ⚠️ **The consequence, recorded because it is a limitation and not an oversight:** a mis-correction is unrecoverable from the app — the old name exists only in whatever the household remembers, or in a Neon point-in-time branch inside the 6-hour window below. The notice says so in plain words. A later feature wanting rename history is adding storage about a minor and owes this table a row of its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **A household-authored movement name**                                            | **Split as of `TEN-2b`.** A name typed **after** `TEN-2b`: until that household is deleted — it carries `household_id`, and `runbooks.md` step 11 (added by `TEN-2a`) deletes it **hard**. ⚠️ **`TEN-2c` changed nothing here — it closed the denial window, not the retention.** Three shapes were kept **indefinitely**, each with a named owner: a row more than one household references and a row whose other referencer has a NULL `household_id` (**`TEN-2c-1`**, the split backfill), and a pre-existing app-authored row nothing references (**`TEN-2b-2`**, the orphan correction). All three were **kept until the fresh start's step 5** (`delete-legacy-movements-2026-11-20`, `CAT-3` R1, run 2026-11-26; none remains), which hard-deletes every global row that is not a catalog row once nothing references it (step 3 removes the seeded household's references). Seeded catalog rows are reference data and are kept. (§3, §4, `runbooks.md` step 11) A (d) repoint's copy: §5. A name replaced by a rename stays on `entries.movement_name` (`MOV-1`) until it is replaced there on request (Q12), or the athlete or the household is erased.                                                                                                             |
| **A Clerk account id in `household_members`**                                     | **New at `AUTH-1` 1b.** While the household exists: `runbooks.md` step 13 deletes it **hard**, and the FK is `NO ACTION`, so the household cannot be deleted without it. ⚠️ **A SOFT-DELETED membership keeps the identifier indefinitely** — §5 applies here as everywhere ("nothing purges them"), and this is the first row where what is retained is a **third-party account id for a named adult** rather than content they authored. The household deletion is its only purge.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **The Clerk user record, its sign-in logs, and the session cookie**               | ⏳ **Held by Clerk, and the window is not written down.** Owed since the production instance was configured (2026-10-29) and newly load-bearing: from `AUTH-1` 1c-3b sign-in is the only way in, so **every** user has one of these — it is no longer an optional surface. `notice.md`'s retention table names it without a window (that document may carry no ⏳), so this row is where the gap is tracked. Console read, on [runbooks.md](../runbooks.md)'s AUTH-1 checklist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **An adult's 13+ statement** (its version and time)                               | **Two columns on `household_members`** (migration `0037`), written by setup's tick since 13+ PR 5 (2026-12-23), in the owner's membership insert; the join screen's when it is built. Kept **until the household is deleted**, as the notice says: a removed member's row is hidden and kept (§5), and the household's erasure deletes it. Not carried by a restore: a restore copies no membership, and the owner bound back by hand has none on record (the notice names the case). **None on record, recorded not filled:** adults of a household set up before the statement (item 12; today the maintainer's own), any adult the `create-household` correction binds (it refuses only from 13+ PR 5b on), and an adult bound to an existing household by the `household-claim` correction, which includes a restored household's owner _(maintainer, 2026-12-17)_.                                                                                                                                                                                                                                                                                                                                                                                                       |
| **A moved workout** (`workout_moves`: its days, an optional reason)               | Written since chunk 2w 2w6 (2026-12-28). Until the workout, program, athlete or household it belongs to is erased, a later move's earlier rows included. Moved home: the reason goes at once, and the rows at that athlete's next schedule write (Move day, Put on, Take off) once 48 hours have passed. ⚠️ With no later schedule write the bare rows stay. The same purge covers soft-deleted weekday rows, which nothing writes until Change days (2w9). Who moved it is never stored, so removing a member changes no move.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **An admission's email** (`admissions`, `BETA1-G1` chunk 1 (d))                   | Written by the admit correction (chunk 2w 2w2). Until the admission is used, when the same write clears it; or, unused, until the correction removes it: `admit --remove` (a removal or an erasure, run for each address the adult was admitted at), `--fresh` or `--recover` replacing an expired row, or the purge (`admit --purge`), run by hand each week once 30 days have passed since it expired (spec K13), or 7 for an invite (`JOIN-1` PR 2; ⚠️ a declined one ends at once and waits for the same purge until PR 3 removes it then), which also deletes the address's Clerk invitations, unless another unused admission there still needs them. ⚠️ By hand: nothing enforces it. A used row (no email and no sender: when it was used, the setup call's id, the household and an invite's public id) is kept with its household and erased with it. An unused create admission names no household, so no household erasure reaches it; those three are what remove it. Hard-deleted either way (§1a).                                                                                                                                                                                                                                                             |
| **A Clerk account with no household** (an invitee who signed in and never set up) | Clerk creates the account at their first sign-in, before any setup. It stays until the person asks for deletion (runbooks.md → Leaving, "Before setup" steps 3–4): the purge deletes the admission and the invitations, never the account. The purge does not delete Clerk accounts _(maintainer, 2026-12-17)_; the notice says such an account stays until its holder asks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **A waitlist entry at Clerk** (an email address, no account)                      | A rule the maintainer controls _(maintainer, 2026-12-01, M7)_: an entry is removed when its invitation goes out, and otherwise every 30 days. ⚠️ By hand, in Clerk's dashboard: nothing enforces it. A household erasure removes its accounts' entries (runbooks.md → Delete a household step 5b). ⏳ What Clerk keeps after an entry is removed is Clerk's, not read back (§7). The sign-in screen no longer offers to join (2026-12-14 entry above, with its open item on Clerk's hosted page); the rule covers the entries made before.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Households' messages in the maintainer's mailbox** (Gmail)                      | While the household is in the beta; deleted when it ends or they leave _(maintainer, 2026-12-01)_. On every deletion, every emailed export and any message naming an erased athlete or carrying their values go on the apply day, those in the confirmation thread included (for a household, its other mail too), and the rest of the confirmation thread once the held branch is deleted (runbooks.md → "Leaving" step 1; Delete a household step 7; Erase one athlete step 6). A request cancelled, objected to and then withdrawn, or lapsed: all its mail, the emailed full copy included, at once (The deletion ledger → Retention; maintainer 2026-12-17). An invitee who never set up: at the weekly purge (runbooks.md → Purge expired admissions). The emails about removing an adult from a group (`MEMBER-1`; none yet): with that removal's ledger entry, or at once if the request is refused or withdrawn. ⚠️ By hand: nothing enforces it.                                                                                                                                                                                                                                                                                                                    |
| **A Clerk account id in the scope-capture bound**                                 | **New at `AUTH-1` 1c-4.** `apps/web/lib/dal/household.ts` → `reportedUnresolved`: a module-level `Set` of `"<scope_outcome>:<clerk_user_id>"` (or `"owner_only:<action>:<clerk_user_id>"` for an authority refusal, one key per action since 2026-11-19), at most 100 keys (`REPORT_CAP`), for **the life of the server process** — gone on the next deploy or cold start. It exists so an unresolved-scope event is captured once per principal instead of once per request, which is a Sentry-quota and alert-noise control. ⚠️ It is **process memory, not storage**: the `Set` is module-private and unexported, nothing reads it outside its own helper, and the id never reaches a log, a response or a Sentry payload (the captures carry a level and a tag only; ADR 0006 obligation 3). Nor does a failed membership read: since `V1-9b` B1-2 it rethrows a `DbWriteError` without drizzle's `params:`, which carried the id. Listed here because §8 is where this repo evidences a retention claim, and the code makes one.                                                                                                                                                                                                                                         |
| ~~Access-gate cookie `mp_gate`~~                                                  | **Retired at `AUTH-1` 1d (2026-11-05).** Nothing sets or reads it. A browser still holding one is sent a `Max-Age=0` tombstone on its next matched response (`apps/web/proxy.ts` → `withRetiredCookies`), so an existing copy is cleared rather than left to expire. ⚠️ The tombstone itself is removable once no live holder can remain — trigger 2027-02-04, `docs/tech-debt.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Timezone cookie `tz`                                                              | One year (`apps/web/lib/constants.ts` → `COOKIE_MAX_AGE`). A coarse location signal, on the child's device. ⚠️ Said "**the same constant**" as the row above, which no longer has one. `COOKIE_MAX_AGE` stays for the `tz` cookie — **two consumers, both writing that cookie** (`tz-sync.tsx` and `scripts/capture.ts`). ⚠️ An earlier draft of this row said "a single consumer", which was wrong.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Theme preference                                                                  | In the browser's `localStorage` (`next-themes`) until the browser is cleared                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **The nav rail's athlete list, in tab memory**                                    | Until sign-out, the sign-in page, a reload or full page load, or the tab closing, whichever is first (`nav-rail-memory.tsx`); the tab closing is the upper bound, a tab kept in the back/forward cache included. Public id, name, kind only; not persisted. ⚠️ **Not re-checked against the server while the tab stays open:** an erasure, archive, rename or member removal made on another device reaches this tab when its next page renders the rail (any navigation, not only a reload), not before. Until then a switch between athletes draws the stored rows; the day page's fallback first checks that the opened athlete's id is among them, but the `/p/new` and `/programs` fallbacks show the stored list with no id check. Since 2026-11-30 that fallback also draws its athlete switcher row below `lg` (`RememberedSwitcher`) from the same rows, after the same id check: a second reader, nothing new sent.                                                                                                                                                                                                                                                                                                                                                 |
| Rate-limit counter (a Clerk user id) at Upstash                                   | Up to twice the window plus a second: the sliding window keeps the current bucket's key for `2 × window + 1s` (`PEXPIRE`, `@upstash/ratelimit` 2.2.0). About 20 minutes for the export (`apps/web/lib/rate-limit.ts` → `EXPORT_RATE_LIMIT`, since 2026-11-19), about 10 for the two mutation limits. Upstash's own retention beyond that TTL is the console read still owed (§7). ⚠️ `GATE_RATE_LIMIT` was the other half of this row and is deleted at `1d`, with the IP it keyed on — see §7.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Playwright CI artifacts (fixture data only)                                       | 7 days (`.github/workflows/ci.yml`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Screenshot images on the public `screenshots` branch                              | Until the PR closes (`.github/workflows/prune-screenshots.yml`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Server error reports at Sentry**                                                | **30 days** — Developer (free) plan, read from Sentry 2026-10-15. Retention is a plan property, not a setting, so a tier change moves it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Request logs at Vercel**                                                        | **24 hours** — Runtime Logs on **Pro**, read from the Vercel console 2026-10-15. Build logs are separate; this row is the one carrying IP addresses. No log drains configured. ⚠️ **Not only IP, time and path during a migration's deploy window:** until V1-9b B1-2, a write that failed `42703` because the deployed code was ahead of the schema logged a `DrizzleQueryError` whose `params` carried the row (a weigh-in, a note). Sentry's scrubber strips them; Next's `console.error` did not. FAM-1's migrations merge when nobody is logging for this reason (runbook → the migration re-run section). Since V1-9b B1-2 every DAL write's error is rethrown without them (`apps/web/lib/dal/quiet-db-errors.ts`: program writes since FAM-1 7a-i, day rows since 12b, entries and athletes since B1-2), so a failed write logs its operation, error type and SQLSTATE, never the row.                                                                                                                                                                                                                                                                                                                                                                                |
| **Database point-in-time window at Neon**                                         | **6 hours** — read from the Neon console 2026-10-15. ⚠️ This is how far back a branch can be cut FROM. It is **not** the 7-day restore branch two rows down, which is cut explicitly and persists on its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A CSV export already downloaded                                                   | Not ours to keep or delete                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| The public repository                                                             | Permanently, including history                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **A Neon restore branch held across a deletion**                                  | 7 days after the apply (3 days for one program, workout or item removed on request), then deleted — a **whole-database** copy, so it holds every household. ⚠️ **No branch of production outlives 7 days from the point its data was taken from** (`OPS-3`): a branch cut from a past point expires 7 days after that point, and a child of a held branch inherits its parent's expiry (runbooks.md → "Cut a Neon RESTORE branch")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **A Neon branch of production cut for a migration**                               | Two kinds, each a **whole-database** copy in production's Neon project, so each holds every household. (a) **A restore branch before a migration or seed** that rewrites, checks or deletes existing rows (runbooks.md → "Cut a Neon RESTORE branch"): no compute, deleted at most 7 days after its data's point. (b) **A branch to rehearse a migration or seed, or test an extension, on production's rows**: compute attached, the maintainer's alone, deleted when that work ends; 7 days at most. It opens with production's role passwords. ⚠️ By hand: nothing enforces (a)'s or (b)'s limit. Dates: two comments on its PR (cut, deleted), dates only (a rehearsal's adds the time), no branch name, host or id; never the deletion ledger. Instances _(maintainer, 2026-12-15)_: A2-ii's two deleted, the restore one 2026-12-15; the fresh start's deleted before 2026-12-15; M2 never cut; M8's first deleted (undated), its re-run cut and deleted 2026-12-15; (b)'s M1 cut 2026-12-15, due 2026-12-22. No other exists                                                                                                                                                                                                                                           |
| **A held branch with compute attached, for a restore sitting** (`OPS-3`)          | 🚧 **Built (`OPS-3` PR 4b, #1008), untested until the Drill log has a `pass` row** (runbooks.md → "Restore one household from a Neon branch" → Drill log); the drill is the first sitting. Only for the sitting: compute is attached to restore one household from it and removed after; the branch keeps its own expiry. While compute is attached it has its own endpoint, readable with its connection string, so the held branch's password is reset on the branch first, or production's rotated after ([OPS-3 plan](../plans/ops-3-restore-drill.md) § 5). **A child cut from it** for a remedy has compute too and holds every household (`db:migrate` runs on it for a schema difference, or a jsonb `'null'` is normalised on it; it keeps its parent's expiry; runbooks.md → "Remedies for two refusals"), so a sitting holds at least two such copies. No step resets the child's password: it is covered only if it inherits the held branch's reset one, or by production's rotation, unverified (the plan's Neon unknown (d)). ⚠️ By hand: the child and the held branch's compute go at the sitting's end (step 7); nothing enforces it                                                                                                                        |
| **The ledger, as a restore reads it** (`OPS-3`)                                   | 🚧 **Built (`OPS-3` PR 4b, #1008), untested until the Drill log has a `pass` row** (runbooks.md → "Restore one household from a Neon branch" → Drill log); the drill is the first sitting. **Read in place, no copy** _(maintainer, 2026-12-23)_. The restore reads the whole ledger, every entry at every grain and for every household, because it refuses when any entry's `target:` line names something it would bring back; that text holds everything the ledger paragraph below lists, requester addresses included. The ledger is a plain file on the operator's machine, outside any synced or backed-up folder, which the restore opens to read and never writes to. The text is held in the restore's memory for the run, is sent nowhere, and none of it is printed but an entry's number (runbooks.md → "The sitting", steps 3 to 7). ⚠️ By hand: nothing checks where the ledger file is kept                                                                                                                                                                                                                                                                                                                                                                  |
| **The restore's copy of one household** (`OPS-3`)                                 | 🚧 **Built (`OPS-3` PR 4b, #1008), untested until the Drill log has a `pass` row** (runbooks.md → "Restore one household from a Neon branch" → Drill log); the drill is the first sitting. In the restore's process memory for one run: the household's rows extracted from the held branch, as text, never written to disk; gone when the run ends. Its output names tables, row counts and match or mismatch, never a value; among the other lines it prints are the source and target Neon endpoint hosts (never a connection string, and nothing for a host that is not a Neon endpoint), counts of the memberships it did not copy (live or hidden, by role), the ledger entry's number with a count of the other mentions of the household's ids, and the ledger's refusals (by line and entry number, never an id). It stays on the operator's terminal                                                                                                                                                                                                                                                                                                                                                                                                                |
| **A sign-in account kept by a household's erasure**                               | A removed member's: until its holder asks for it to be deleted; nothing in the database points to it once the household is gone, so it is found only in Clerk's user list, and nothing purges it. One live in another household: as that household's sign-in, and deleted by that household's erasure (`PRIV-3` 2b-ii, §5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **A deletion-ledger entry**                                                       | 7 days and 6 hours after its apply, at every grain (after the restore's commit for a reversed one); one for an adult removed from a group (`member`, none written until `MEMBER-1` PR 2) also at once if the removal is undone, or never ran; an entry still waiting (`pending`) as its procedure says, then the same; one holding a "clear the name" answer that has not run, until the name is cleared (then 7 days and 6 hours after that), or the copy is removed or the answer withdrawn (then at once, or 7 days and 6 hours after its apply if later), or the household is erased (with the household's own entry; if the household is put back, the answer stands again and the entry is kept), with no date limit until 3c's name-clearing script ships _(maintainer, 2026-12-11)_; a household request cancelled before anything was written is deleted then, and one `cancelled after the (d) repoint` 6 hours after its restore branch's recorded expiry. See below.                                                                                                                                                                                                                                                                                              |
| **A deletion's requester address** (ledger, household entry)                      | From the request until the held restore branch is deleted (step 7): the 7-day pause plus 7 days, about 14 days as a rule, longer only while a request waits on its own re-confirmation, which lapses 7 days after it is sent: the entry and the address go then (about 21 days at most; erasure-40 (b)); and while a request is paused by another owner's or an adult athlete's objection, or is stopped, before day 0 or on the apply day, because someone who must be told cannot be or it is not clear who must be, with no date limit until the maintainer decides, when it resumes or is cancelled (erasure-40 (a); `process/household-erasure-tells-adults`). Also while the apply itself is held up on our side (a pre-flight fix, a moved date). A request that never reaches the apply: removed when it is cancelled (one cancelled after the (d) repoint loses the address at the cancel, though its entry stays for its branch); a request the step-0 role check refuses is never recorded. Written in no other note the operator keeps (not the ops notes, not the corrections table): a restore sitting reads the ledger in place and makes no copy (runbooks.md → The deletion ledger → Retention) _(maintainer, 2026-12-17)_. ⚠️ By hand: nothing enforces it. |

⚠️ **The deletion ledger is a store of personal data that the deletion procedure creates**
([runbooks.md](../runbooks.md) → the ledger). It holds the request date, a household `public_id`, the grain (`household`), Clerk user ids with their two marks (`here: live|hidden`,
`elsewhere: yes|no`), each account's re-check dates and answers and whether it was deleted or kept (and why), or `Requester account: not in the block`,
the apply date and the apply's restore point (a time and a WAL position), the held restore branch's name and expiry and the date it was deleted, the date the waitlist and the invitation were cleared (or `none found`, never an address), for the fresh start the in-app export's and full copy's outcome (each taken or declined), its target line (`target: household <public_id> <state>`, the one line `OPS-3`'s restore checks), the requester's mark on the account block (`asked: yes`), who asked for the deletion (`Requester: owner` or `maintainer`, never a name: only that requester may ask for the household back), and, only once a restore of the household is authorised, the reversal's date and how it was confirmed, the restore's commit time and the endpoint label of each branch the restore read (`source:`, the held branch's and any remedy child's); and the target host, the apply's `production pin: yes` line and the checkout's commit, the households notes,
whether the (d) repoint ran and on how many movements (never a name), the full copy's delivery date or that it was declined, the outcome (`committed`, `unknown` and its reconciliation, or
`cancelled after the (d) repoint`) and **the requester's address**, the owner's sign-in address that confirmed the request, removed from the entry when the held restore branch is deleted (the date recorded) and written in no other note the operator keeps — data about an identifiable family, and a permanent record that
they asked to be deleted, unless it is cleared. **An athlete entry** (FAM-1 step 5, "Erase one
athlete", run by `erase-athlete` since `PRIV-3` 3-ii) holds the profile `public_id`; the requesting
household's `public_id`, read from the sign-in membership of the owner who confirmed the request and never off the profile
row _(maintainer, 2026-12-05, erasure-9 Q2)_; who asked (`owner` or `adult`); grain `athlete`; the
programs the dry run listed as only that athlete's, each with the household's keep-or-remove answer
(program `public_id`s and answers only, never a name or an internal id, never a copy's or an item's
answer; erasure-9 Q2); the outcome (`committed`, `unknown` and its reconciliation, or
`cancelled`); the apply's restore point; the target host; the apply's `production pin: yes` line and
the checkout's commit; how the request was confirmed (`owner's sign-in address` or `the adult's sign-in address`, never the address itself) and the dates; the full copy, delivered on a date or
declined; and no Clerk ids unless the adult athlete
also asked for their sign-in account to go. Never the athlete's name or the id tail the dry run
prints to compare with the request, and never the requester's Clerk id, which is read at a hidden
prompt to check the household and not kept, and never the dry run's `removable` marks. **A withdrawn request** (`cancelled`, at
any point before the apply) has its entry deleted then, and all its mail at once, the emailed full copy included, as does a lapsed one. An entry paused by another owner's or the adult athlete's objection, or stopped for the maintainer before day 0, is kept with no date limit until the maintainer decides. **An item entry** ("Remove one program, workout or typed item on request") holds the removed
program's, workout's or item's `public_id`, the household's keep-or-remove answers by the `public_id` of
each copy or item they were asked about, whether the alternative was offered and the removal accepted,
a count of adult athletes told, the dates a copy was sent and confirmed, how the request was confirmed
(never the address itself) and the dates (deleted at once if nothing is removed because the household took the alternative or withdrew; a
refusal is kept as `refused: asked again` or `held: maintainer`, below, since `PRIV-3` 3c-ii; a Q12 rename's
entry is kept, with its new, neutral name so a restore can be replayed, and never the old text); never which athletes were
on it, and no Clerk ids. One that follows an athlete's erasure (a copy's or an item's "remove", or a
program's on an adult's own request) is opened when the household gives that answer, marked `follows
an athlete erasure` with that request's date, holds nothing of the athlete's (never the profile's
`public_id`), and is held until the erasure has run; if the erasure is withdrawn, it is deleted then
unless the household says that removal still stands. **A program removal run by `remove-programs`**
("Erase one athlete" step 5a, or a program nothing refers to, `PRIV-3` 3b-ii) is one entry per
program removed, each holding the household's `public_id` and the program's `public_id`, the run's
first entry also its kept copies' `public_id`s with the household's answer (keep, clear the name, or
remove), the outcome
(`committed`; `unknown` and its read-back; `refused: asked again`; `held: maintainer`, when another
household's row blocks it, told to no one; `withdrawn`), the target host and the dates; never which check refused or
whose row it was. **A workout or item removal run by `remove-workout` or `remove-item`** (`PRIV-3`
3c-ii, when no one's data refers to it) is one entry with the same fields: the household's
`public_id`, the workout's or item's `public_id`, for a workout its kept copies' `public_id`s with
the household's answer and a count of adult athletes told (the adults on the program it leaves,
counted by `profiles.kind`, never listed), the outcome (`refused: asked again` when only the
household's own rows refer to it; `held: maintainer` when another household's do, or another
household's athlete is assigned to the workout's program, whatever the household's own), the target host and the dates; never which check refused, whose row it was, or who
is on the program. **A member entry** (an adult removed from a group, `MEMBER-1`) holds the request and
apply dates, the household's `public_id`, the removed membership's `public_id` (its target line) and who asked
(`Requester: owner`, `self` or `maintainer`); never an address, a Clerk id or a name. It is kept so that a
restore of the whole database cannot give that adult access again, and is deleted at once if the removal
is undone, or if the apply refused or never ran. From `MEMBER-1` PR 4 it also lists the deletion requests the removal
cancelled, until everyone is told (each request's id, the group's or athlete's `public_id`, and whether that
athlete is 13–17 or 18 or older): that PR re-reads this passage. ⚠️ **None is written yet, a rule kept by hand:** the
correction that removes an adult is `MEMBER-1` PR 2. The notice has a row for it since 2026-12-30. Every entry, at every grain, also holds one target line naming the id it is about
and its state (`pending`, `removed`, `renamed`, `reversing` or `reversed`; runbooks.md → "How an entry
is written"), and is kept 7 days and 6 hours after its apply (`OPS-3`, 2026-12-10; item entries were
kept 3 days before): no branch of production outlives 7 days from its data's point, and a branch can be
cut from at most 6 hours back. `refused: asked again` is kept until the household
answers: asked once more, with no answer 30 days after that question it counts as keep and the
entry is deleted _(maintainer, 2026-12-08, erasure-19)_; `held: maintainer` until the removal runs,
then as `committed`, or, after 7 days, the household is asked again (keep it, or wait): with no answer
30 days after that question it counts as keep and the entry is deleted, and a "wait" lasts 30 days, after
which a removal that still cannot run is asked about once more, with no answer 30 days after that
question counting as keep, the entry staying `held: maintainer` throughout (the `refused: asked again`
timing, not its label) _(maintainer, 2026-12-15)_; a second "wait" is not settled yet. The row that holds it is another
household's and is never cleared by us _(maintainer, 2026-12-15)_; `withdrawn` is deleted then. An entry holding a kept copy's `clear the name` answer that has not run is kept until the name is cleared (`PRIV-3` 3c's script records `cleared:` and its date against the answer; then 7 days and 6 hours after that apply) or that copy is removed or the answer withdrawn (then at once, or 7 days and 6 hours after the entry's own apply if that is later), or the household is erased (then with the household's own entry; if the household is put back, the answer stands again and the entry is kept), every such entry written since 3b-ii (2026-12-10) included _(maintainer, 2026-12-10)_: without it the answer would be deleted before the script that runs it exists. The hold has no date limit until 3c-iii ships _(maintainer, 2026-12-11)_. A `waiting` athlete entry left from before 3b-ii is
kept as it was until step 5a runs for its programs, then as an athlete entry. It exists only because `OPS-3` cannot
make a deletion survive a database restore without it, it lives **outside git and outside the restorable database**,
and it is deleted 7 days and 6 hours after its apply (runbooks.md → "The deletion ledger" → Retention).

The three ⏳ rows are **named rather than guessed**: a false number in a notice is worse than an
admitted gap. Filling them is on `PRIV-2`'s acceptance — the PR that publishes the URL — and on
[beta-1.md](../milestones/beta-1.md)'s exit criteria.

## 9. Personal data committed to this public repository

🔴 **This is the sharpest thing in this document.** It is not about the database; it is about the
source tree.

**The committed data was broader than [plan.md](../plan.md)'s `OSS-1` audit recorded.** That audit
(dated 2026-08-11, and flagged stale in its own blocker box) concluded there is _"no measurement
history… no health record, and no log data"_. **That conclusion did not hold**: a data correction
landed in 2026-10-01 carrying log-row identifiers and weigh-in clock times for a named minor.

> ### ✅ Swept 2026-10-08 — `OSS-1` follow-up
>
> **The two children's given names are out of the working tree**, along with their ages and the real
> bodyweight values that were quoted as contract examples. **Before: 309 occurrences across 57 files.
> After: 1**, listed under "What remains" below.
>
> ⚠️ **A rename is not a removal, and this document does not claim it is.** `git log -S` on either
> removed name still finds every prior value across the repository's history, and the commit author and
> email are in every commit regardless. What the sweep achieves is the **forward** exposure: every
> future commit, preview deploy and PR screenshot is clean **by construction**, which is the property
> that matters when another household is invited in (`TEN-1`). History rewriting was out of scope and
> was not done.

### The surface, and what each class got

The real surface was **57 files / 309 occurrences** — the five classes below plus **a sixth this
section had missed**. Established with `git grep -il` and reconciled against this table (note git's
POSIX regex has no `\b`, so the counts come from a token pattern, not a word-boundary one).

| Class                                     | Where                                                                                                                                                                                           | Fix                                                                                                                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixture identities                        | `packages/db/src/seed.ts`, `packages/shared/src/seed-ids.ts`, `packages/db/scripts/verify.ts`, `apps/web/e2e/**`, unit tests                                                                    | **Renamed** to role names, hoisted to `SEED_PROFILE_NAME` / `SEED_PROFILE_2_NAME` so the next rename is two lines                                                                                                                                  |
| Names as exported API symbols             | `packages/db/src/index.ts`, `packages/db/src/seed.ts`, `apps/web/lib/routine/contract.test.ts`                                                                                                  | **Renamed, clean break** — no deprecated alias. See the decision below                                                                                                                                                                             |
| Names bound to prescribed loads           | `packages/shared/src/programming.ts`                                                                                                                                                            | **Renamed.** The claim "a named minor wired to a per-child load, in shipped source" was **stale**: `PROGRAM_SEED` ships every per-athlete load as `null` (`db:verify` asserts it). The names were identifier labels and one doc-comment example    |
| A per-minor program table                 | `docs/programs/kids-sc-foundation-archived.md`                                                                                                                                                  | **Scrubbed, not renamed** — the per-athlete load/rep columns are deleted. See the decision below                                                                                                                                                   |
| Real log rows quoted as doc examples      | `packages/shared/src/csv/row.ts`, `apps/web/lib/csv/strength-log.test.ts`, `docs/csv-export-contract.md`                                                                                        | **Scrubbed, not renamed** — the examples now quote the already-cleared `docs/samples/legacy-csv/` corpus verbatim. See the decision below                                                                                                          |
| Dated incidents about a named minor       | `packages/db/scripts/corrections/registry.ts` + its `README.md`, `packages/db/scripts/correct.ts`, `strength-form.tsx`, `docs/status.md`, a changelog fragment                                  | **De-named** — the correction `name`s now describe the **defect**, not the person; prose reads "an athlete"                                                                                                                                        |
| 🆕 **Real bodyweight VALUES as examples** | `docs/csv-export-contract.md`, `docs/csv-recording-gaps.md`, `packages/shared/src/csv/bodyweight.ts`, `apps/web/lib/csv/strength-log.test.ts`, `apps/web/lib/entries/format-value-unit.test.ts` | **A class this section missed.** `71` / `71.0` / `71.2` / `71.4` were a real weigh-in series, which is the one class [SECURITY.md](../../.github/SECURITY.md) singles out as privileged. Replaced with the sample corpus's already-replaced values |
| 🆕 **Two minors' ages and bodyweights**   | `docs/plans/v1-10-two-week-program-source.md` frontmatter, and the `OSS-1` finding row in `docs/plan.md` that **restated** them                                                                 | **A class this section missed.** Removed from both                                                                                                                                                                                                 |

**Still committed, deliberately:** the seed's **fixed, zero-entropy** household and profile `public_id`s
(`packages/shared/src/seed-ids.ts`) — which is why `SEC-6` exists and why no code may ever treat a seed
id as authorization. Unchanged by this sweep.

`docs/samples/legacy-csv/` keeps its own `Athlete A` / `Athlete B` labels and its 2020 dates: a
different corpus, deliberately **not** fixtures, scrubbed before it ever reached `main` and cleared for
release in its own [README](../samples/legacy-csv/README.md). The fixtures use `One`/`Two` instead,
because the program's day roles are already Day A / Day B.

### The three judgement calls, with reasoning

**1. The exported symbol took a clean break, not an alias.** The second profile's seeded-routine export
is now `SEED_ATHLETE_TWO_ROUTINE`. Every consumer was checked first: three in-workspace sites (the definition
in `packages/db/src/seed.ts`, the re-export in `packages/db/src/index.ts`, and one import in
`apps/web/lib/routine/contract.test.ts`), plus doc mentions. `@mat-plan/db` is `private: true` and has
never been published, so there is no downstream consumer to deprecate for — and an alias would have
**left the name in the public API surface**, which is the one thing the sweep exists to remove. The
A≠B routine contrast the symbol carries is load-bearing and survives unchanged.

**2. The archived program table was scrubbed, not renamed** —
`docs/programs/kids-sc-foundation-archived.md`. It carried four columns (a load and a rep target per
child) across 21 rows: a minor's prescribed training programme. **A rename only de-labels that; the
numbers were the exposure.** Kept: the day split, the order, the movements and the shared prescription —
the part a re-seed actually needs. Dropped: the per-athlete numbers, which that file's own note already
said must be re-confirmed against logged working sets before use, so there was no forward value to trade
against. The shipped `PROGRAM_SEED` already seeds every per-athlete load as `null`, so the scrubbed table
matches how a program is seeded today.

**3. The CSV contract's example rows now quote the cleared corpus verbatim** —
`docs/csv-export-contract.md`, `packages/shared/src/csv/row.ts`,
`apps/web/lib/csv/strength-log.test.ts`. These were **pre-scrub** copies of rows that already exist,
scrubbed, in `docs/samples/legacy-csv/` — the doc was quoting a version of its own evidence file that
the evidence file no longer contains. **Checked before changing them, because they are load-bearing for
the byte-faithful contract**: the property each vector pins is the _bare inch marks in an unquoted field_
(`30" box`), the unescaped comma, `SKIPPED`, `sub-failure` and the slash-list arity — **not** the name or
the date. So aligning them to the committed sample rows preserves every tripwire byte-for-byte while
removing the names, the real dates and the real bodyweight values. No real row is required to pin the
contract; a real _shape_ is, and the shape is unchanged. This is strictly better than deleting the
examples, and it makes the quoted rows checkable against a committed file instead of unverifiable prose.

**Retained with reasons: `docs/plans/v1-10-two-week-program-source.md`.** Its ages and bodyweights are
gone. Its **de-named per-athlete load splits stay**, because they are the evidence for a schema decision
— that `prescription_targets` must be **per profile** rather than per block, since two athletes on one
prescription genuinely carry different loads. Delete the split and the only record of _why_ that table
exists goes with it. This follows the standard the repo already set and reviewed for
`docs/samples/legacy-csv/`: names, dates and bodyweight **values** out, de-named strength loads in. The
difference from decision 2 is that the archived doc is **packaged for re-seeding** (its numbers are an
instruction), while this one is a dated **design record** (its numbers are testimony about shape), and the
file now says so at the top. A stricter call remains available if the maintainer wants it. Its
frontmatter names its author by role and its source with no surname and no dated path _(maintainer,
2026-12-15)_; history keeps the earlier lines.
**Its weekday layout stays as well** _(maintainer, 2026-12-15; proposed 2026-12-13 from #1077's
review)_: strength on Monday, Wednesday and Friday, conditioning on Tuesday and Thursday, an optional
Saturday and rest on Sunday. That is the program's design, a common five-day split, and says nothing
about when or where anyone is: its practice-day rows are written for whichever day has an evening
practice, never for a named one. A household's real weekly timetable is a different thing.
⚠️ **Since FAM-1 step 1 no production re-seed path exists** (plan D10: `PROGRAM_SEED` is written only
to test databases). The archived doc stays as the record of a block that may return, through the
program builder or a test seed; its numbers are still an instruction, not testimony.

### What remains — residuals, not oversights

1. 🔴 **Git history.** `git log -S` finds every removed value across the repository's history, and the
   commit author and email are in every commit. Removing it means `git filter-repo` plus a force-push and
   a re-clone, which was **not** in this sweep's scope and remains an open, un-chosen option
   ([plan.md](../plan.md) → `OSS-1` → "The names question").
2. ⚠️ **One occurrence in the working tree, and it stays.**
   `packages/db/migrations/0012_bodyweight_one_per_day.sql` carries a given name in a **comment**. It is an
   **applied** migration: the forward-only guard (`.github/workflows/ci.yml`) permits only **added** files
   under `packages/db/migrations/`, because a migration's SQL is hashed in `__drizzle_migrations` and
   editing it makes prod and the repo diverge. Changing a comment is not worth breaking the one DB rule
   that has no exception. It goes only if history is rewritten, which is residual 1.
3. ⚠️ **The `screenshots` branch.** `prune-screenshots.yml` deletes image files when a PR closes but does
   not rewrite that branch, so earlier screenshots of the picker and Today remain reachable in its history.
   Noted, not acted on.
4. ⚠️ **PR refs #152–#167** still carry a third-party roster of minors that only GitHub Support can purge
   (`OSS-1`).
5. **The production database held the household's own names, on purpose, until the fresh start.**
   The real names in `profiles.name` were the household's own legitimate data. Since `OPS-2` PR 1
   production's seed writes no profile at all (it was `onConflictDoNothing` on `public_id` before, so
   it never renamed a live row either). The fresh start's step 3 hard-deleted the seeded household
   with its profiles (2026-11-26), and its restore branch was deleted before 2026-12-15 (§8 → "A Neon
   branch of production cut for a migration"), so no copy of production holds them now.

6. ⚠️ **A correction keeps the ids and save times of an athlete's erased weigh-ins.** The bodyweight de-dup in `packages/db/scripts/corrections/registry.ts` (lines 283–300, #200) commits the athlete's profile `public_id`, the day (2026-09-30) and the unit, and three weigh-in rows' `public_id`s with their `entries.updated_at` tokens to the microsecond (`KEEPER`, `LOSERS`): which profile weighed in three times that day, and when each reading was saved. §1a has declared both personal since `BETA1-G1`
   (2026-12-01). The rows themselves were hard-deleted at the fresh start (2026-11-26), so the values point at nothing in production, and the fresh start's restore branch, the last copy that held those rows, was deleted before 2026-12-15 (residual 5, §8). They stay in the working tree, as the correction's own guard, and
   in history (residual 1). Noted, not acted on.

7. ⚠️ **A real weekly timetable, removed from the working tree 2026-12-12, but for one comment.** The `SCHED-2` row in
   [plan.md](../plan.md) quoted the household's athletes' weekly training times by weekday from
   2026-09-24, and six other files repeated the time the household logs at, until a privacy
   review found them. Each now says "in the evening" or describes the week in general terms. One copy
   stays in the working tree, and two outside it:
   - **An applied migration's comment.** `packages/db/migrations/0032_cat3_a1_catalog_tables.sql`
     states the logging window in 24-hour form as a merge condition. The forward-only guard forbids
     editing an applied migration (residual 2's reason), so it goes only if history is rewritten.
   - **Git history** (residual 1), including the removal's own diff: `git log -S` finds the commits that
     add or remove a given form.
   - **An old pull request's description edit history.** Its current text was replaced on 2026-12-13,
     but GitHub keeps each earlier revision until it is deleted from the description's "edited" menu.
     _Owed by the maintainer._

   **The ref scan does not cover them yet.** Adding the times to the maintainer's `OSS-1` term list is
   owed. Even then the scan finds only the forms the list carries. It ignores case, but an en dash and a
   hyphen are different terms, as are a time with and without a space before "pm", "pm" and "p.m.", and
   the 12-hour and 24-hour forms. A bare clock time also matches unrelated timestamps.

**Status:** `OSS-1`'s rename is **done**; the Beta 0 blocker it held is cleared.

### The scan's own copies, on the maintainer's machine (`OSS-1` scan of every ref)

The scan that proves the residuals above ([runbooks.md](../runbooks.md) → "Scan every ref for personal
data") needs a list of what to look for, and that list is personal data itself. None of these is in
the repository, in CI or on any server; `.local-secrets/` is git-ignored, and the scan refuses a file
that git would track.

| Held where                                                                           | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Kept for how long                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.local-secrets/pii-terms.txt`, one machine, mode 0600                               | **The term list:** the household's given names, the maintainer's name as a commit author, and every third-party given and family name (roster children, coaches, parents, clubs, tournaments). The most concentrated copy of this section.                                                                                                                                                                                                                                | While the scan is still run: before each new family is invited. Deleted when that stops.                                                                                                                                |
| `.local-secrets/pii-scan-ids-<time>.json`, same machine, mode 0600                   | Per run, the **failing** matches only: blob, tree, commit and tag ids, the commits that introduced them (a force-pushed-over head's included), the replaced heads still served but not fetchable, the refs that still reach them, pull-request addresses and activity-log entry ids, and which term line matched. No matched text and no term (a ref name or address that holds one is written as `[#<line>]`). They point at where the data is while it is still served. | The file from before a removal: until the removal is proved by id (the runbook's proof step) and its dated outcome is recorded here; then deleted. A passing run's file holds nothing: deleted after reading.           |
| `.local-secrets/pii-signoff.json`, same machine, mode 0600                           | The sign-off: the date the maintainer accepted the household's residuals, and SHA-256 digests of the remote, of each ref name (with its commit id) and of each household term with its options. A digest of a name can be guessed, so it is kept like the term list.                                                                                                                                                                                                      | As long as that acceptance stands; deleted with the term list.                                                                                                                                                          |
| A private temporary folder (mode 0700) under the user's temp directory, during a run | A mirror clone of the whole remote, plus the heads a force-push replaced: every copy of the data in this section.                                                                                                                                                                                                                                                                                                                                                         | The run: removed when the scan ends, fails or gets a catchable signal. A hard kill (`kill -9`, a power cut) leaves it until the next scan or push on that machine with the same temp directory, which removes it first. |

---

## Where each rule lives

So the next change edits one file, not four:

| Claim                                                 | Owner                                                   |
| ----------------------------------------------------- | ------------------------------------------------------- |
| What is stored, who receives it, retention, residuals | **this file**                                           |
| What we tell people, in plain language                | [notice.md](./notice.md)                                |
| The threat model, bodyweight-is-privileged, logging   | [.github/SECURITY.md](../../.github/SECURITY.md)        |
| The deletion procedure                                | [runbooks.md](../runbooks.md)                           |
| The byte-level CSV contract                           | [csv-export-contract.md](../csv-export-contract.md)     |
| Accepted shortcuts and their payoff plan              | [tech-debt.md](../tech-debt.md)                         |
| "Not legal advice"                                    | [notice.md](./notice.md) → About this notice (one copy) |
