# ADR 0010 — The API: one server, several transports

**Status:** Accepted _(the maintainer, 2026-11-30)_ · **Date:** 2026-11-30 · **Scope:** later.
**Nothing is built by this ADR**; it fixes the rules now so the contracts written before then do not
foreclose them. Build-time numbers (batch caps, clock bounds, the probe's script) belong to the build
plan. **Backlog id:** `API-1`. **Relates:** [ADR 0006](./0006-household-addressing.md) (404, never
403), [plan.md → SCALE-1](../plan.md#scale-1), [plan.md → v1.5](../plan.md) (the sync route),
[SECURITY.md](../../.github/SECURITY.md) → "API shape" and "Tokens / secrets" (amended with this ADR).

## Delta 2026-12-30

**Source.** [A Change from an out-of-date phone](../plans/td-stale-change.md). Additive, so no `/api/vN`.

- **The row amend takes an optional `seenValues`: the row's numbers as the client showed them.** When
  the stored row is neither those nor the numbers sent, nothing is written and the answer is
  `{ ok: true, applied: false }` with the stored row in `values`. It stays optional for good, since
  requiring it later would break older clients; one that sends none is written over whatever is stored.
- **It is for an online Change.** On the sync route §5's client timestamp decides, and there the loser
  may be the earlier tap, where here it is the later one. So a write on the sync route carries no
  `seenValues`, and one rule at a time decides a write. §5's "Not chosen: `expected_version`" stands
  for that route. ⚠️ **`API-1` decides what an online web Change does once an outbox exists:** sent by
  §5's rule alone, the later tap would again replace another device's newer number with nothing said. An
  online amend stamps §5's timestamp column like any other write.
- **§5's replay table, Change:** one retried after its numbers were replaced by another device's answers
  `applied: false` with the newer row, where it used to write its own again.
- **`applied: false` to an amend that carried it means the person's number was not saved.** The client
  says so and shows `values`; it never resends without the person, with one exception: when `values`
  are numbers it sent itself and got no answer for, it may send the amend once more from those.
- **A client sends `seenValues` exactly as it read them,** quantities it does not know included: the
  whole row is compared, so one left out makes every Change read as out of date.
- **Numbers are compared as stored (`numeric(8,3)`),** so a retry of a finer number reads as out of
  date. No screen sends one.

**Source.** [`JOIN-1`](../plans/beta1-join.md) PR 2's contract, checked against §1 to §6. It fits, and
three lines are recorded:

- **§1: joining and declining stay on the web, beside setup.** Both need the caller's verified primary
  address read from Clerk, and an adult in no group has nothing else a native client could show.
- **§5: `joinHousehold` is replayed by two ids,** its `clientId` (the admission's `used_client_id`) and
  the invite's id. `declineInvite` carries no `clientId`: a repeat finds nothing to end and answers the
  same success.
- **§6: `in_another_group` is a word about the caller, not the resource,** as `not_linked` is
  (§ Delta 2026-12-09). Only the join answers it, so no API route maps it.

## Delta 2026-12-24

**Source.** [BETA1-G2](../plan.md#beta1-g2)'s contract, checked against §1 to §6 before its freeze, as
PR 7 of [F0's plan](../plans/beta1-g2-f0-contract.md). It records what the spec's
[§ Checked against ADR 0010](../specs/beta-1-g2-three-to-five-groups.md#checked-against-adr-0010) and
[Delta 1](../specs/beta-1-g2-three-to-five-groups.md#delta-1-2026-12-23-details-settled-before-the-freeze)
settled, and what [Delta 2](../specs/beta-1-g2-three-to-five-groups.md#delta-2-2026-12-24-the-maintainers-later-decisions)
changed (a replacement can be taken off and put back until its day is official). **Nothing here is built.** Where
it and the sections below disagree, this block wins.

**It rests on ADR 0007's Amendments 7 and 8** for one thing: an ended day's facts are kept before an edit can
change them, and the day is settled later. The bullets marked † follow from it.

### §1: the day's zone, and where the new actions sit

- **Once a group's time zone is stored, the day comes from the store.** It is the household's zone, or
  the athlete's own where one is set. The `X-Time-Zone` header, like the web's cookie, then only
  suggests the first zone an owner is asked to confirm. A device never changes a stored zone, and a
  request whose header disagrees with it is not refused for that. Until a zone is stored, §1's rule
  stands: the header gives the zone, and a missing one is refused.

| Action                                                                                                                                                                                                                                                                 | Kind of call      | So                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| `addForgottenSets`, `logUnplannedSet`, `logActivity`; the corrections `amendUnplannedSet` and `amendActivity`; delete and restore (`hideEntriesSchema`, `restoreHiddenSchema`, widened)                                                                                | Logging writes    | A Server Action at G2; the sync route once v1.5 adds the outbox, and §5 covers them                                   |
| `setItemNote`, `removeItemNote`                                                                                                                                                                                                                                        | Online only at G2 | Each sends the version of the note the person saw (below). No time is taken from the phone, so §5 does not cover them |
| `replaceWorkout`, `cancelReplacement`, `putBackReplacement`; `saveRotation`, the switch between set days and turns, `setStartingSlot`; `setTarget`, `removeTarget`; `copyProgram`, `copyAndSwitch`; archiving and restoring a program or a movement; `setHideCounters` | Planning writes   | Online only                                                                                                           |
| `setTrainingZone`, `setStreakPolicy`; `excuseDays`, `changeExcusal`, `revokeExcusal`; `changeRole`, `removeMember`, `leaveHousehold`; archiving and restoring an athlete; `askForExport` and its download                                                              | Household admin   | Web only                                                                                                              |

- **Archiving and restoring an athlete leave §1's planning writes** ("profiles"), because an owner
  confirms them from G2's groups slice (S7) on. Adding and changing an athlete stay there.
- **`setHideCounters` is placed here, not by the spec** _(maintainer, 2026-12-24)_: online only, and open
  to a native app. Any adult may call it and it is not confirmed, so it is not household admin.
- **No table G2 adds takes a write from an outbox.** §5 applies to `entries` and `sessions`, as before.
  An outbox that carries the item note would have to add `item_notes`.

### §5 and §6: how a repeat is known, and what it answers

The spec's [§ Writes](../specs/beta-1-g2-three-to-five-groups.md#writes) names one of four ways for each
action:

- **Row:** its `clientId` is UNIQUE on the row it made.
- **Last:** its `clientId` is kept beside the thing it saved, until the next save replaces it. No read
  returns it.
- **State:** the thing is already as asked.
- **Intent:** the `clientId` its audit row keeps.

| Action                                                               | Known by                                        | A repeat answers                                                                                               |
| -------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `addForgottenSets`                                                   | Row, one `clientId` for each set                | One result for each set, in input order; the first result, while the row is unchanged, else as below           |
| `logUnplannedSet`, `logActivity`                                     | Row: the entry's `clientId`                     | The first result, while the row is unchanged, else as below                                                    |
| Amend, un-tick, delete, restore                                      | As today                                        | As today                                                                                                       |
| `setItemNote`                                                        | Last, judged **before** `stale`                 | `ok`, sent with the same words, while the note is still the one that save wrote. Changed since: `stale`        |
| `removeItemNote`                                                     | State                                           | `ok`, while no note is there. Another note there: `stale`                                                      |
| `replaceWorkout`, `putBackReplacement`; `cancelReplacement`          | Row; state                                      | The first result, while the row is unchanged ‡; `ok`                                                           |
| `saveWorkout`, `saveRotation`, the switch between set days and turns | Last: `saveClientId`, judged **before** `stale` | `ok`, while the saved version is still the one that save wrote. Changed since: `stale`, with what is saved now |
| A new workout's first save (`editVersion: null`)                     | Its `workoutClientId`, then `saveClientId`      | As the row above; never a second workout                                                                       |
| `setStartingSlot`, `setHideCounters`                                 | State                                           | `ok`                                                                                                           |
| `setTarget`; `removeTarget`                                          | Last; state                                     | `ok`                                                                                                           |
| `copyProgram`, `copyAndSwitch`                                       | Row: the new program's `clientId`               | The first result; never a second program                                                                       |
| Archiving and restoring a program or a movement                      | State                                           | `ok`                                                                                                           |
| `setTrainingZone`, `setStreakPolicy`                                 | Row                                             | `ok`. The newest policy row for a start day applies, so a late repeat of an older one changes nothing          |
| `excuseDays`; `changeExcusal`; `revokeExcusal`                       | Row; last; state (the excusal's revoked mark)   | `ok`, never `settled`, for a repeat that is recognized; for `excuseDays`, while the row is unchanged ‡         |
| `changeRole`; `removeMember`                                         | Intent; intent, then state                      | `ok`, never `last_owner`                                                                                       |
| `leaveHousehold`                                                     | State, by the membership's public id            | `ok`                                                                                                           |
| `askForExport`                                                       | Row, in `export_requests`                       | The first result. The download uses it up, once                                                                |

- **Two people on one note** _(maintainer, 2026-12-24)_. Saving or removing a note sends the version the
  person saw, or says they saw none. If the note there now is a different one, or the one they saw is gone
  when they save, nothing is written and the answer is `stale`. The page then shows the newer note, or
  says it was removed, keeps what was typed in the open page only, and asks before replacing or removing
  anything. The version is the note's own saved time, never its save id. A note hidden with its session is
  not gone: removing it erases it, and no restore brings it back. The spec says the same
  (§ Writes, D31, and Delta 1, item 12).
- **The order inside a write:** signed in, in the household, allowed by role, the target found in the
  caller's own group, **a repeat**, confirmed, then the state checks. One exception: a repeat of leaving,
  or of lowering your own role, is recognized first and answers `ok`. Any other repeat from a person who
  has since been removed is refused.
- **The version key is `editVersion`.** `revision` and `confirmed` stay unused by every G2 shape: they
  are the names §5's first rule for an outbox needs.

**Stated limits,** as in § Delta 2026-11-30: a client repeats only a request that got no answer, within
minutes.

- **A repeat known by state, after someone undid the first call, is a new request.** An archive sent
  again after a Restore archives again. Accepted _(maintainer, 2026-12-24)_. A program does so only if
  the list sent still matches, and otherwise answers `in_use`. No history is lost. Restore is one tap,
  and anyone put back on in between is put on again. Removing a note is the exception: a
  newer note there answers `stale` and stays. For `cancelReplacement` after a put-back, F0's programs shapes
  settle it, by what the call names.
- **So is a repeat known by its last save, after another save replaced it.** A target is written
  again, and a change to an excusal is judged as a new one. A workout, a rotation or a note is not: the
  version sent no longer matches, so the answer is `stale`. One case the version alone
  does not catch: a note saved where there was none, and removed by someone since. That repeat is refused
  too, never written again; [ADR 0008](./0008-deletion.md) (Amendment 3, point 7) leaves how to
  S3's plan. It answers `stale`, carrying nothing (F0's PR 8). ⚠️ The version cannot show this case, and
  S3's and S5's plans keep nothing that could, so S5 owes either a stored mark or an amendment here. A mark would hold no
  words, have an end date, and get its own row in the spec's Privacy table.
- **A repeat of a logged set or activity whose row changed since** (`addForgottenSets`, for each set,
  `logUnplannedSet` and `logActivity`; F0's PR 8). It is known before the day or the workout is judged. Corrected since
  (`entries.amended`): `ok`, with what is stored now and `applied: false`. Deleted since: `own_hidden`, as a ✓
  answers it, and it stays deleted. An id used by another group, athlete or day: `not_found`.
- **‡ Still owed, by the F0 PR that writes each shape, before it is frozen:** what a repeat of
  `replaceWorkout`, `putBackReplacement` or `excuseDays` answers
  when its row was corrected, hidden, cancelled or revoked since. The spec says how the repeat is
  known, not that answer. It rests on a stored fact, as § Delta 2026-11-30 asks, and may need its
  own arm in the result, as the ✓ needed `applied: false`.

### §5: a set that arrives late

- **† It answers `closed_day`, never `settled`.** Only the three excusal writes, and taking off or
  putting back a replacement, answer `settled`. A
  forgotten set's window shuts before its day can settle, for an offline client's set too.
- **† A later program edit does not drop it.** The ended day was captured before that edit, and the
  capture still lists the row. This keeps § Delta 2026-11-30's third rule for an ended day, against
  a program edit. A move is not captured, so one that arrived first can leave the set with no
  workout that day (`not_scheduled` for a ✓, `not_started` for a forgotten set). That case, and a workout not yet
  started today, stay `API-1`'s decision. One already started today is captured by the edit (Delta 2, item 10).
- **† A correction, a delete or a restore is never refused because the day is old.** On a settled day
  its success carries `dayFinal: true`. A restore after the 30 days answers `expired`, judged from the
  day in the token.
- **The rule that a soft note never becomes a late refusal still holds.** `check_weights` refuses only
  planning writes, which are online.

### §6: two words about the caller, and refusals that carry data

- **`not_owner` is the web's word for §6's `forbidden`:** the target is in the caller's own group, and
  the caller's role does not permit the write. Over HTTP it is 403 with `forbidden`.
- **`confirm_again` is new: 403, beside `forbidden`.** The role permits the write, but the sign-in is
  not recent enough. A client signs the person in again and repeats the call; it does not treat it as a
  lack of permission. Every G2 action that answers it is web only, so no native client meets it yet.
- **Unlike `forbidden`, both words are members of the shared result types** of the actions that answer
  them, not transport envelopes. The one exception is archiving and restoring an athlete, whose answer is
  the page's `ActionState`. Two texts say no list may gain such a word: `program-contract.md` (its
  refusals table) and the docblock of `TRANSPORT_REFUSALS`. F0's PR 4, which defines both words, corrects
  them.
- **Every other word G2 adds is a domain word:** 409, no amendment needed.
- **A refusal may carry data, and it travels as extension members beside `reason`:**

| `reason`                                                                                                | Carries                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settled`                                                                                               | From the excusal writes, `firstAllowedDay`; from `cancelReplacement` and `putBackReplacement`, nothing the spec names; F0's programs shapes may add it                                                                                                                                                        |
| The question before a save empties a replacement (Delta 2, item 13; F0's programs shapes name the word) | The replacement that would have nothing left to do                                                                                                                                                                                                                                                            |
| `overlaps`                                                                                              | The public id and the two days of the excusal in the way, never its reason                                                                                                                                                                                                                                    |
| `in_use`                                                                                                | The people on the program now, in the archive panel's row shape                                                                                                                                                                                                                                               |
| `stale`                                                                                                 | From `saveWorkout`, the saved draft with its `editVersion`; from `saveRotation` and the switch, the mode, order and `editVersion` held now, or only a new preview (the spec's Delta 5, item 4); from a copy, `saveWeek`, `setStartingSlot`, `setItemNote` and `removeItemNote`, nothing: the page reads again |
| `check_weights`                                                                                         | `CheckWeight` or `CheckProgramWeight`: the weights asked about, the athletes, and each one's last weight and its day, or that they have none to compare                                                                                                                                                       |
| `started`                                                                                               | From one record's restore, the workout's name and the day each version was first due; from every other write, nothing                                                                                                                                                                                         |

- **What a refusal carries is as private as a read. Only `reason` may ever be logged or reported.**
  Names, drafts, days and weights go to no log and no error report, on any transport. So a handler never
  copies them into the problem's `title` or `detail`.
- **No such key is named `type`, `title`, `status`, `detail` or `instance`,** which RFC 9457 defines.

## Delta 2026-12-24 (weight writes)

**Source.** [BETA1-G1](../plan.md#beta1-g1)'s spec § Delta 11, G1b's weight rules.

- **`entries.amended` has two more setters.** § Delta 2026-12-10's "nothing else does" now reads: the
  row amend, `removeWeight` and `changeWeightKind`. A late retry of a ✓ whose weight was removed
  answers `applied: false` with the row as it is.
- **§1:** `removeWeight`, `restoreWeight` and `changeWeightKind` are logging writes.
- **§5's replay table gains three rows,** in the spec's § Replay contract: Remove by its stored id,
  Restore by the rows live again under that id, the kind change by state.
- **§5's first rule is adopted for weights now.** An untouched weight is stored as the number the page
  showed. The source is compared by its number, not by a revision, which stays the outbox's. For weights this
  replaces "the server filling an untouched value when a ✓ arrives is G1's rule" and §5's "G1 keeps the
  fill at arrival"; reps keep both.

## Delta 2026-12-10

**Source.** [BETA1-G1](../plan.md#beta1-g1)'s spec § Delta 7, decision 1: the line the freeze was to
carry and merged without.

- **§5's replay table, ✓: "amended since" rests on a stored fact, the flag `entries.amended`
  (TRUE or NULL).** The row amend (`amendRow`) sets it TRUE on every amend it accepts, an
  unchanged value included, and nothing
  else does, so it stays NULL on bodyweight and practice entries; the revive clears it to NULL in
  its own write, never in the un-hide a re-tick shares. After the checks that run before the
  replay lookup (the open day; the held entry's own coordinates, else `not_found`), a replay under
  the entry's current `clientId` answers `own_hidden` while the entry is hidden; while it is live,
  `{ ok: true, applied: false }` with the stored row in `values` when the flag is TRUE, and
  the identical first answer otherwise. The first ✓ writes `clientId` and only a revive replaces
  it, so "since this ✓" means since the first ✓ or the latest reviving one. No time is stored:
  nothing reads one, and §5's last-writer-wins keeps its own client-timestamp column. A column of
  chunk 1's migration (a) (spec § Delta 7, decision 10); no shape changes.

## Delta 2026-12-09

**Source.** [BETA1-G1](../plan.md#beta1-g1)'s contract freeze (chunk 0 PR 11, item 5): this ADR re-read
section by section against the frozen shapes. Nothing in them forecloses a second transport. Five
lines are recorded here; the spec carries the same in its § Delta 6.

- **§1 and "Keeping this current": `not_linked` is a word about the caller, not the resource.** It
  is answered by the web's setup only (§1 keeps setup on the web). A native client's counterpart is
  `GET /api/v1/me`'s membership state (§3), never a setup call.
- **§2: a client meets a new `reason` as a generic failure.** The shared result schemas close
  `reason` as an enum, which is right for the web, deployed in lockstep. A generated contract
  document publishes `reason` as an open string, and the v1.5 outbox does not parse a response
  with the closed enums.
- **§6: the contract accepts any UUID version; clients mint v7.** `uuidSchema` does not check the
  version, so a published contract says "a UUID" and the rule for clients stays v7.
- **Setup's outcomes have one copy: the spec's K13 table.** The table below (§ Delta 2026-11-30,
  "Setup's four outcomes") had already lost two rows (`not_linked` for a join admission, and
  `not_found` for a `clientId` another household's setup used); it is replaced by a pointer.
- **§5's replay table, `changeDays`: a surviving stamp is a replay, not a new write.** The lookup
  reads soft-deleted weekday rows too; a change found by any surviving stamp never writes again and
  answers what those stamps show, so after the 48-hour purge it may answer a smaller success, with
  the replay's own effective day as `from` where none can be rebuilt. Only a replay whose every
  stamp was purged is a new write (spec § Delta 6, decision 7).

## Delta 2026-11-30

**Source.** [BETA1-G1](../plan.md#beta1-g1) finalizes a contract, so it is checked against §1 to §6
as § Keeping this current asks (step 0b-i of
[chunk 0's plan](../plans/beta1-g1-chunk-0-contract.md)). This block records what that check
settled, from the spec's
[§ ADR 0010](../specs/beta-1-g1-first-invited-family.md#adr-0010-847) and
[§ Replay contract](../specs/beta-1-g1-first-invited-family.md#replay-contract-chunk-0b-a-freeze-blocker).
Where it and the sections below disagree, this block wins.

**Two kinds of line.** The §1 placement and the replay table are **G1's contract**: the G1 writers
are built to them. The three rules under §5 are for **a later out-of-order transport**. They are
text only: G1 builds no outbox, no offline path and no new field for them, and no G1 shape
forecloses them.

### §1: where the new actions sit

| Action                                     | Kind of call    | So                                                              |
| ------------------------------------------ | --------------- | --------------------------------------------------------------- |
| `addExtra`, `removeExtra`, `restoreExtra`  | Logging writes  | A Server Action at G1; the sync route once v1.5 adds the outbox |
| `moveWorkout`, `changeDays`, `copyStarter` | Planning writes | Online only                                                     |
| `setupHousehold`                           | Household admin | Web only                                                        |

- **Every schedule write is a planning write, online only:** a move, Change days, Put on and
  Take off.
- **Logging writes stay online at G1.** The outbox is v1.5's, so the server filling an untouched
  value when a ✓ arrives is G1's rule.
- **The refusal words G1 adds are domain words.** They are additive under §2 and answer 409 under
  §6, so they need no amendment.

### §5 and §6: what a replay answers at G1

§5 and §6 ask that a replay has one effect and the first call's answer. **That holds when nothing
has changed since. Where something has, each row states the actual answer,** and names the stored
fact the answer rests on. Nothing here calls convergence an identical result. A row that cannot be
answered from a stored fact changes the contract before it is frozen, not after.

| Action                  | Recognised by                                                                                                                                                                                                                                                                                                                                   | A replay answers                                                                                                                                                                                                                                                                             | Case             |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| ✓ (`logRow`)            | The entry's `client_id` (UNIQUE), read before any program check, as today                                                                                                                                                                                                                                                                       | Unchanged since: the identical original success, the stored row as first written. Amended since (`entries.amended` TRUE, § Delta 2026-12-10): `{ ok: true, applied: false }`, with the current row as the answer's `values`. **Nothing is refilled** from a set or target that changed since | RG20, RG37       |
| Un-tick, re-tick        | State, as today: an entry already hidden answers its token; one already live answers its row                                                                                                                                                                                                                                                    | The same result                                                                                                                                                                                                                                                                              | Today's          |
| Change (amend)          | State: a field equal to what is stored is not a change                                                                                                                                                                                                                                                                                          | The stored row. The field keeps the origin and mark the first call gave it                                                                                                                                                                                                                   | Today's          |
| `addExtra`              | Its entry's `client_id` (UNIQUE)                                                                                                                                                                                                                                                                                                                | The stored entry                                                                                                                                                                                                                                                                             | L11's            |
| `removeExtra`           | State, as un-tick                                                                                                                                                                                                                                                                                                                               | The same result                                                                                                                                                                                                                                                                              | L11's            |
| `restoreExtra`          | State, as re-tick: an extra that is live again answers as it is                                                                                                                                                                                                                                                                                 | The same result                                                                                                                                                                                                                                                                              | L11's            |
| Put on, Take off        | State, as today                                                                                                                                                                                                                                                                                                                                 | The same result                                                                                                                                                                                                                                                                              | Today's          |
| `moveWorkout`           | Its `change_id` on a move row of that athlete and program, live, superseded or cleared. A move home: **first** its own `clientId` in `cleared_by_client_id` on that occurrence's rows (the identical success, whatever has happened since, so a replay never clears a newer move: RG43); only then, the occurrence already on the day asked for | Live or superseded: the same success, and no second row. **Cleared by a move home since: `{ ok: false, reason: 'moved_home' }`, and nothing is written**                                                                                                                                     | RG22, RG23, RG40 |
| `changeDays`            | Its `change_id` on a weekday row of that assignment, as `opened_by_change_id` or `closed_by_change_id`, soft-deleted rows included. A later change never erases it                                                                                                                                                                              | No second write. A surviving stamp answers what the stamps show: the same success, or after the purge a smaller one (§ Delta 2026-12-09)                                                                                                                                                     | RG22             |
| `copyStarter`           | The program's `client_id` (unique per household, as a new program's). With another `clientId`, the household's live `starter_slug`                                                                                                                                                                                                              | The first result. Another `clientId` answers `{ ok: true, existed: true }` with the copy the household has. It is not a refusal and not a new word                                                                                                                                           | O2's             |
| `setupHousehold`        | `admissions.used_client_id`, written with `used_at`, on an admission whose household is among the caller's memberships                                                                                                                                                                                                                          | K13's outcomes (the spec's § Changed shapes)                                                                                                                                                                                                                                                 | RG10             |
| A future out-of-order ✓ | Not built at G1                                                                                                                                                                                                                                                                                                                                 | The confirmed value, never the source's newer one (§5's first rule, below)                                                                                                                                                                                                                   | RG34             |

**Setup's outcomes** are the spec's K13 table ([§ Changed shapes](../specs/beta-1-g1-first-invited-family.md), one copy; replaced here 2026-12-09, § Delta 2026-12-09). The same-id check runs first, so a retry never turns into `existed: true`.

- **A state-based success for setup and for the starter is a G1 rule of that action, not the
  model.** `ID-1` keeps a second membership open, which is why the lookup is worded "an admission
  whose household is among the caller's memberships" and never "the caller's own membership".
- **Every replay lookup is scoped to the caller's household** (§5): a move's by its athlete and
  program, a setup's by the caller's memberships. `db:verify` proves each.
- **On a row write, §5's `current` is spelled `values`.** A row write's success already promises
  that `values` is the row as it is now stored, so a losing write, or a replay of a ✓ whose row
  has since been amended, answers `{ ok: true, applied: false }` with that field. A replay of a ✓
  whose row is unchanged answers the identical original success, with no `applied: false`. A second
  field holding the same row could disagree with `values`.
- **`removeExtra` and `restoreExtra` are recognised by state at G1.** Each already carries a
  `clientId`, and G1 neither stores it nor looks it up. What §5 still owes them, with un-tick and
  re-tick, is the kept ids.

**Stated limits.** Each is a bound, not an expected path: a client replays only a request that got
no answer, within minutes.

- **A schedule write that changes nothing stores nothing,** so it leaves no stamp for a replay to
  find. There are three:
  - a move home that found the occurrence already home;
  - a plain move to the occurrence's current destination;
  - an unchanged Change days.

  A retry of one after an intervening change is therefore **a new request**: the move can supersede
  or clear the newer move, and the Change days can apply its old selection again. Each retry
  writes its own stamp, so a second retry of it is recognised. Logging writes are unaffected,
  because their replays are state-based. RG46 holds a case for each of the three, with an
  intervening write.

- **A replay whose every stamp was purged is a new write;** one with a surviving stamp is not
  (§ Delta 2026-12-09). The purge takes cleared
  moves and soft-deleted weekday rows older than 48 hours
  ([ADR 0007](./0007-scheduling-model.md), Amendment 6).
- **A `clientId` that a revive replaced is not remembered.** Unchanged at G1; §5 owns it, with the
  outbox.

### §5: three rules for a later out-of-order transport

An outbox can deliver a ✓ after the set or target it copied from has changed, or after the schedule
has. Last-writer-wins on the destination row covers neither.

**1. A confirmation keeps the value it showed.**

- **The write carries what it showed:** for each untouched field, the value displayed and a
  revision of its source. The revision is the source set's `updated_at` for a copy or for last
  time, or the target's version. A typed field sends its value, as today.
- **The server stores the confirmed value, never the source's newer one.** It derives the origin
  itself. If the source it would fill from still has that revision and that value, the value is
  stored with its derived origin. Otherwise it is stored as `typed`.
- **No origin is taken from the client.** A wrong revision only costs the write its derived origin.
- **The example** (RG34): a tap confirms a copy of 10; the source set is amended to 15 before the
  write is delivered; the stored value is 10, `typed`. Never 15.
- **Why G1 does not need it:** online, the same race needs two devices inside one page view. G1
  keeps the fill at arrival there, and the answer's `values` show what was stored.
- **Why G1 does not foreclose it:** an untouched field stays absent from `values`, so a confirmed
  block can sit beside `values`, and the day shape can carry a revision beside each logged value and
  each target as an optional field. Both are additive (§2).

**2. A soft note never becomes a late refusal.** A far-weight note or a weigh-in note asks the
person before a value is kept. Under an outbox the device raises the note, from the reference it
showed, before it queues the write, and a queued write that arrives is stored. The server still
works out the never-copy mark itself, against the reference at arrival. Where that differs from what
the device showed, only the mark differs.

**3. Work shown as due is not dropped by a later schedule edit.** A ✓ queued for a day the device
showed the workout due on is not refused `not_scheduled` because a Change days, a Take off or a move
reached the server first. How it is stored, as shown or as an extra, is `API-1`'s decision. Online,
G1 keeps the check at arrival.

## Context

A native client (iOS / Android) cannot call a Server Action and carries no cookie. The goal is that it
is **a second transport over the same server code**: the same DAL functions, the same writers, the
same zod contracts in `packages/shared`, the same household scope.

Much of that already holds (read 2026-11-30): writes follow `SCALE-1` (a shared zod input, a typed
`{ ok: true, … } | { ok: false, reason }` result, refusals never thrown); the DAL and writers take the
day and zone as arguments, and only `getActiveTimeZone()` reads the `tz` cookie; the principal is one
fail-closed function, `getCurrentUser()` (`apps/web/lib/dal/session.ts`), and the proxy matcher
includes `/api`; the day read is a shared schema (`dayPlanSchema`).

Three things do not, and each gets dearer as more code is written against today's shape:

- **Every logging writer stamps `updated_at` with the server's `now()`.** An outbox delivers edits out
  of order, so server time lets a stale edit win (`docs/tech-debt.md`: set-edit LWW; C6).
- **Only a ✓ carries a `clientId`.** Un-tick, re-tick and change-a-value do not, re-tick needs a
  `hiddenAt` the server issues, and a revive forgets the `clientId` it replaced
  (`day-shapes.ts`, plan D35: _"a transport that can replay old attempts must first keep the replaced
  ids"_).
- **No answer says "your credential is missing or expired".** `TRANSPORT_REFUSALS` answers
  `not_found` for no session. Right for the web, which redirects; a native client must know when to
  refresh its token.

## Decision

### 1. Which transport carries which call

| Kind of call                                                                                                                                    | Web app                                                                  | Native client                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| **Reads** (day plan, athletes, programs, catalog, history)                                                                                      | RSC → DAL                                                                | `GET /api/v1/…` → the same DAL                                                                                                   |
| **Logging writes** (✓, change a value, un-tick, re-tick, clear and restore a day, bodyweight, practice)                                         | Server Action → DAL → writer; `POST /api/sync` once v1.5 adds the outbox | `POST /api/sync` only (a tap is a batch of one)                                                                                  |
| **Planning writes** (programs, workouts, weeks, assign, take off, profiles ⚠️ except archiving and restoring one, § Delta 2026-12-24, new item) | Server Action → DAL                                                      | `POST` / `PATCH /api/v1/…` → the same DAL. **Online only**                                                                       |
| **Household admin** (invites, roles, deletion) and the **zip export**                                                                           | Web only                                                                 | Not in v1; the app links to the web                                                                                              |
| **MCP**                                                                                                                                         | —                                                                        | `MCP-1`'s own household token, resolved by **its own** principal function, never by widening `getCurrentUser()`'s `acceptsToken` |

- **The web app never calls `/api/v1`.** The one exception is the v1.5 outbox calling `/api/sync`.
  **`/api/sync` keeps its name and is part of v1**; a breaking change to it is `/api/v2/sync`.
- **Planning writes are online-only** _(the maintainer, 2026-11-30: "for now")_: they need their refusal
  at the tap. If a client must edit a program offline, §5 has to cover programs.
- **A handler is transport only:** principal → rate limit → zod parse → **the DAL function the Server
  Action calls** → the result mapped to HTTP (§6), through one helper, `apiEntry()` in
  `apps/web/lib/api/`, the twin of `enterMutation` (`apps/web/app/p/mutation-entry.ts`). The
  import-pins guard (`apps/web/test/program-imports.test.ts`) extends: a file under `app/api/` takes
  its **first-party** imports only from `lib/dal`, `lib/api` and `@mat-plan/shared`.
- **Day and zone are explicit:** the day in the path or body, the zone in an `X-Time-Zone` header (an
  IANA name, validated as the cookie is). A missing zone is the schema's refusal (`invalid` or
  `bad_value`), never a silent UTC. A stored zone is `ID-1` keep-open item 4's.
  ⚠️ Once a zone is stored, the header only suggests a first one (§ Delta 2026-12-24).
- **No CORS.** Lists that can grow are cursor-paginated with a maximum page size (SECURITY.md).

### 2. Versioning and deprecation

- The major version is in the path. **Inside v1, additive only:** new endpoints, optional inputs, new
  output fields. Clients ignore unknown fields and **treat an unknown `reason` as a generic failure**,
  so the refusal words milestones add stay additive.
- **Breaking** (a field removed, renamed, retyped or made required; a meaning changed) means `/api/v2`
  beside v1 over the same DAL, with `Deprecation` (RFC 9745), `Sunset` (RFC 8594) and
  `Link: rel="deprecation"` on v1, kept long enough for store apps to update (the window is the build
  plan's).
- **A minimum-client-version switch** (426, `upgrade_required`) exists from the first release, so a
  client that writes bad data can be stopped.
- **The contract document is generated** from the zod schemas and snapshot-tested; a non-additive change
  fails outside a v2 PR.

### 3. Native authentication

- **Clerk session tokens as `Authorization: Bearer <jwt>`**, through the existing `getCurrentUser()`.
  Clerk's backend verifies a header token as a session token and `auth()` accepts session tokens by
  default, so no second auth path is expected. **Unverified at the pinned version: a probe is the first
  step of building `API-1`.** If it fails, the fix goes inside `getCurrentUser()`, never in a handler.
- **The probe** runs on a preview from a signed-in browser (`fetch` with the header set from
  `Clerk.session.getToken()`), so no deployment-protection bypass secret is created. It checks the valid,
  missing, expired, tampered, other-instance and cookie-only cases, and what `azp` a native token
  carries. Previews use Clerk's development instance, so **production is re-checked** before a client
  ships, and again on a Clerk major bump.
- **`authorizedParties` stays unset unless the probe shows how native tokens fill `azp`**; setting it
  as routine hardening could lock native clients out.
- **Verify tokens locally** (`CLERK_JWT_KEY`) before `/api/v1` ships, and put a firewall rule on
  `/api/v1`. Without the local key, a token with an unknown key id makes Clerk fetch its key set on
  every request, and the rate limits (keyed on the principal) never see an unauthenticated request.
  That is already true of every route the proxy matches; the API makes it scriptable.
- **`/api/v1` is bearer-only:** `apiEntry()` refuses a request without an `Authorization` header before
  resolving a principal, even with a session cookie. **`/api/sync`** also takes the cookie for the
  v1.5 web outbox, only when no `Authorization` header is sent, with an `Origin` that is present and an
  exact match (missing or `null` refused) and a JSON body.
- **A valid token whose user is in no household** gets 404 on every resource (they hold none), and
  `GET /api/v1/me` reports the membership state, so a client of an erased household clears its copy
  rather than refreshing a token in a loop.

### 4. Read DTOs are shared zod schemas

- Every read an `/api/v1` endpoint returns has its schema in `packages/shared`; the DAL returns the
  `z.infer` type, and the handler returns it through `schema.parse()`, which strips unnamed fields: "a
  minimal DTO, never a raw row" becomes code.
- **A component never assembles a DTO** from rows or other DTOs; it formats one.
- Retrofit only what an endpoint serves, when it is built. **The general rule waits for `API-1`'s first
  build PR** (a second consumer): _a DTO that leaves the server, as an `/api` response or as props to a
  client component, is a zod schema in `packages/shared`._ Until then it is preferred, not a gate.

### 5. Edit conflicts and replays on the sync route

**Last-writer-wins on the client's timestamp, for every row a client can write from an outbox** (the
logging writes in §1). Planning writes are online and arrive in order, so server order is edit order;
the stale-tab clobber (C6) is an optimistic-concurrency item of its own.

- **Why the client's clock:** arrival order is not edit order; the tap's time on the device is.
- **Shape:** a client-timestamp column on each such row, written from the request; `updated_at` stays
  the server's audit clock. A write applies when `incoming >= stored`. A timestamp too far in the
  future is clamped to the server's now, so a wrong clock cannot win every later conflict; one too old
  is refused (the bounds are the build plan's).
- **Soft deletes and un-ticks are writes too,** timestamped, and lose to a newer edit. A correction that
  hard-deletes a row a client may still hold leaves a tombstone, or an outbox replay recreates it.
- **A losing write is not a refusal:** `{ ok: true, applied: false, current }`, so the client converges.
- **Every row write on the sync route carries its own `clientId`**, un-tick, re-tick and change-a-value
  included; the server **keeps the ids it has processed or replaced**; and re-tick is reshaped so an
  offline client can send it without the server-issued `hiddenAt`. That is D35's precondition.
- **Replays and `current` are scoped to the caller's household.** `clientId` is globally unique, so a
  lookup by it alone would answer with another household's row to anyone holding a leaked id. Every
  replay lookup filters by the scoped profile, as `writers/bodyweight.ts`'s does today, with a
  `db:verify` proof.
- **Not chosen:** a version counter with `expected_version` (needs a conflict screen); hybrid logical
  clocks or CRDTs (nothing needs causal merge); server time (the defect above).

### 6. Rate limits, idempotency and the error shape

- **One budget per person, whatever the transport:** API writes spend the existing per-user windows
  (`MUTATION_RATE_LIMIT`, `ROW_WRITE_RATE_LIMIT`, `apps/web/lib/rate-limit.ts`); sync spends one row
  write per item and is checked for the whole batch before parsing; API reads get a sibling limiter.
  A batch has an item cap and a byte cap counted as the body is read, not from `Content-Length`.
- **Idempotency:** a UUIDv7 `clientId` per item in the body, a DB `UNIQUE`, `ON CONFLICT`, per-item
  results; a replay returns the identical result. Not an `Idempotency-Key` header (SECURITY.md amended).
- **Errors are RFC 9457 Problem Details** (`application/problem+json`: `type`, `title`, `status`) that
  **also carry `ok: false` and `reason` as extension members**, so the body still parses as the typed
  result. Success bodies are the typed result.
  ⚠️ A refusal's data travels the same way, and only `reason` may be logged (§ Delta 2026-12-24).

| Outcome                                                                          | HTTP                                    | `reason`                                  |
| -------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------- |
| success                                                                          | 200 (201 on a create)                   | —                                         |
| input refused by the schema                                                      | 422                                     | `invalid` (program) or `bad_value` (row)  |
| no such id, or another household's                                               | 404                                     | `not_found` (ADR 0006: indistinguishable) |
| an id in the caller's own household that its role or token scope does not permit | 403                                     | `forbidden`                               |
| any other domain refusal, present or future                                      | 409                                     | its word                                  |
| missing, expired or invalid credential                                           | **401**                                 | `unauthenticated`                         |
| client below the minimum version                                                 | 426                                     | `upgrade_required`                        |
| batch or body too large                                                          | 413                                     | `too_large`                               |
| over the rate limit                                                              | 429 + `Retry-After`                     | `retry`                                   |
| unexpected throw                                                                 | 500                                     | `error`; Sentry-captured, no internals    |
| a sync batch                                                                     | 200 unless the whole request is refused | per-item results, in input order          |

- **401 for a credential** _(the maintainer, 2026-11-30)_, decided **from the `Authorization` header
  alone, before any id is read**, so it says nothing about any resource; ADR 0006's rule is untouched.
- **403 is SECURITY.md's one exception** (an id inside the caller's household its scope does not
  permit: an owner-only action, a read-only token). Everything else that cannot be seen is 404.
  ⚠️ `confirm_again` is a second 403 word, and `not_owner` maps to `forbidden` (§ Delta 2026-12-24).
- **`unauthenticated`, `forbidden`, `upgrade_required`, `too_large` and `error` are transport
  envelopes**, not members of `PROGRAM_REFUSALS` or `ROW_REFUSALS`; the shared unions are unchanged,
  and the web keeps answering `not_found` for no session. `TRANSPORT_REFUSALS`' docblock is amended,
  to point here, in the PR that builds `apiEntry()`.

## Keeping this current

This ADR is amended in docs while nothing is built, so it never drifts far from the contracts it will
be built against. The trigger is **a contract being finalized**, not a date:

- **A spec or plan that finalizes a contract** (a milestone's chunk 0, a new action, a new read DTO, a
  refusal word, a table a client writes) checks it against §1–§6. Where they conflict, **one of the two
  changes in the same PR**: the contract, or this ADR by a dated `## Delta <date>` block at the top.
  AGENTS.md (Server conventions → API), [write-spec](../../.claude/skills/write-spec/SKILL.md) and
  [add-server-action](../../.claude/skills/add-server-action/SKILL.md) carry the step.
- **A new domain refusal word needs no amendment** (§6's 409 row covers it). One about the caller
  rather than the resource does.
- **A new table a client writes** names, in its plan, whether §5 applies.
- **Each release's planning** (Beta 1, then the pilot) re-reads this ADR once, when its contracts are
  frozen.

## Consequences

- No code changes now; nothing here is wired, and nothing here may be cited as a gate.
- Building `API-1`, in order: the probe; `apiEntry()` with one read, local token verification, the
  import-pins extension and the snapshot guard; §5's columns, ids and writers (several PRs, by the
  migration queue rule); `/api/sync` (v1.5's row, built once for both clients); then endpoints
  screen by screen. Most of the cost is §5, which offline pays anyway.
- No new processor (Clerk's native SDKs are the same Clerk). The data inventory changes when a native
  client ships (device copies of minors' data), not with this ADR. Tokens and request bodies are never
  logged or sent to Sentry.
