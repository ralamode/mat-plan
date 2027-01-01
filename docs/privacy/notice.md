# Privacy notice — mat-plan

**Last updated: 2026-12-31. This is a beta.**

mat-plan is a training log for athletes 13 and older. It records what an athlete did in a session:
the movements, the sets and reps, the weight lifted, and their bodyweight when they weigh in. Some
athletes are 13 to 17, so this is health information about minors, and this notice tries to be
straight with you about all of it: what is stored, who can see it, who else it passes through, how
long it is kept, and how to get it back or get rid of it.

It is written by the person who built and runs the app. It is a side project, maintained a few hours
a week, and the source code is public. Where something is not yet as good as it should be, this notice
says so rather than leaving you to find out.

---

## Who it is for

- **A group is the athletes and adults who share one log.** Its admins are the adults who can
  export an athlete's log, archive an athlete, and ask for an athlete or the whole group to be deleted;
  today every adult with a sign-in to a group is one. This notice called them "household" and "owner" until 21 December 2026.
- **mat-plan is for people 13 or older.** We do not check ages: each adult states it (below), and
  an athlete we know to be under 13 is never added.
- **Only adults (18 or older) have accounts.** An adult signs in and can add other athletes, every
  one of them 13 or older. Athletes under 18 never sign in.
- **Each adult ticks one statement when they set up a group or join one:** "I'm 18 or older,
  and everyone I add will be 13 or older." We store which version of that statement you ticked, and
  when. We do not ask for anyone's age or date of birth. The setup screen asks for this tick before it
  makes a group. Joining a group in the app is not built yet.
- **Two kinds of adult have no statement on record.** An adult in a group set up before the
  statement existed: today that is only the maintainer's own. And an adult we add to an existing
  group by hand: they are not asked. That will include the admin who asked for a
  group to be deleted, once we can put a group back ("What remains afterwards").
- **If we learn an athlete is under 13,** we erase that athlete without waiting for anyone to ask,
  and tell the group's admins.

## What we store

Everything here is entered by you or by your athlete, except a ready-made program your group
chooses to copy (below) and what is recorded automatically: how
each number in a logged set was entered (below), the technical bits and the sign-in details
below. Nothing is bought, imported or inferred.

### About the people in your group

- A **name** for each athlete. Whatever you type — a first name, a nickname, "Athlete 1". It is up to you
  how identifying that is.
- The group's **name**, typed when it is set up. The box starts filled in with "Home", and that is
  enough: a family name is not needed. A group we set up by hand is named "Home". No screen shows
  the name yet and it is not in the export. It can't be changed in the app: ask and we change it. It
  is kept until the group is deleted.
- Whether each athlete is **13–17 or 18 or older**. That is all; there is no age and no date of
  birth.
  _(The database has an unused column for a date of birth. Nothing writes to it and the app never asks
  for one. It is listed here because the schema is public and you would otherwise find it.)_

### What gets logged

- **Bodyweight** — a number, a unit, a date, and whether it was morning or another time.
- **Training** — the movements, how many sets, how many reps, the weight used or a time,
  distance or count, whether the set
  was bodyweight or banded, and what day of the program it was. For a set logged from a program, the
  app also records whether each number was typed, filled in from the program's target, or copied from
  an earlier set. Sets logged before this was added may have no such record.
  An **extra** is an exercise you add to today that is not in the athlete's program. The app stores the movement and,
  if you enter them, how many sets and the reps, time, distance or count, and no weight. A distance is stored with the
  unit you pick. The app also records that the reps, time, distance or count was typed.
- **Wrestling practice** — how many minutes, and the day. Typed by whoever logs it (before 16
  November 2026 a tap always recorded 90 minutes).
- **Earlier check-ins and wake-up times** — whether a habit was done or a count, and the day, and
  the clock time a wake-up was tapped. These are still stored from before November 2026; the day page
  no longer records new ones.
- **How a session felt** — a note typed in a free-text box. Notes typed before November 2026 are
  still stored; the app no longer asks for one.
- **A daily readiness colour** (green, yellow, red), and the program your group is following,
  including any prescribed loads written for a specific athlete.
- **Programs you build yourself** (the **Programs** screen, opened from the home screen): anyone
  signed in to your group can create and rename a program, write and change its workouts, add
  a movement of your own, rename a movement your group added, set its week and copy a workout,
  put an athlete on a program or take
  them off it, and, from an athlete's page, change the order their programs show in. What is
  stored: a program's name, its
  workouts' names and descriptions, the label you give a workout on a day of the week, and, when you
  copy a workout from another of your programs, that program's name as it was when you copied it.
  For each exercise in a workout: its instructions and rest note, the name you give a superset
  (exercises done together), and the targets you set (sets, reps, and a weight, time, distance or
  count). **You can also copy a ready-made program**, Daily Five, into your group. Anyone signed in to your
  group can copy it, and can change the copy. The copy is stored like a program you build. It comes with no
  weights, and nobody is on it until someone in your group puts them on. The app also keeps which program is that
  copy, even if you rename or change it, so that if someone asks for another, the app offers the one you
  have. Programs, copied ones included, belong to the group, so removing one athlete does not
  remove them; deleting the group does. A movement name someone in your group types with "+ New item" is added to the list that anyone signed in to your group picks from, and it
  stays in that list whether or not any program still uses it. Anyone signed in to your group
  can rename it, in Group settings; it can't be removed in the
  app. Please type only the name of an exercise, never a person's name or anything personal.
  In the builder, a workout taken off a day of the program's week or moved to another day of that week (with its label) is hidden, not erased, and so is an exercise you remove from a workout or swap for another, a target you clear and a workout you save with nothing in it. These pile up: nothing in the app can show,
  restore, export or erase them, and they stay until the program or the group is removed.
  **Who is on which program**: which athlete is on it, from which day and through which day, and on
  which days of the week. That belongs to the athlete, and goes with them if they are removed. Taking
  an athlete off a program keeps the record that they were on it. If they had not started yet, or the
  program only started that day and nothing was logged in it, the record is hidden rather than kept on the athlete's list; it is
  still held until the athlete or the group is erased.
  When an athlete logs a workout, its name as it was that day, and the name you gave a superset
  (exercises done together), are kept with the session, so renaming or deleting the workout later
  does not change what was logged. A movement your group added is different: when someone renames
  it, the app shows the new name on past days too, and each log still holds the name it had when
  it was logged.
- **A workout moved to another day.** Anyone signed in to your group can move one workout to another
  day, for any athlete who is not archived. The app stores which workout it was, the day it was due, the
  days it moved from and to, and a reason if you pick one (rest, competition, travel, family or other;
  there is no box to type in). Everyone in your group can see the move and its reason.
  If the workout is moved again, the app stops showing the earlier move but keeps it, with its reason.
  **A move is kept until the athlete, the workout, its program or the group is deleted, unless the
  workout is put back on its own day.** Putting it back erases the reasons from the database at once
  and hides the days it moved between. Those days are deleted the first time, 48 hours or more later,
  that the athlete is put on a program, taken off one or has a workout moved; if none of those
  happens, they stay. A workout can be put back only while it is still due on its own day and the
  athlete is not archived, until a set of it is logged on the new day, and for 7 days after the day it
  was due. It also can't be put back while the same workout from another day has been moved onto that
  day.

**The text boxes have no filter.** The **group's name**; an **athlete's name**; and, in the program builder, a program's name, a workout's name and
description, each exercise's instructions and rest note, the name of a superset, the label
of a workout on a day (in the week and when copying), and the name of a movement you add with
"+ New item" or rename. Whatever goes in is stored exactly as typed — and a name is now typed when an athlete is **created**, not only when one is renamed, so it
is the first thing the app asks about an athlete. A first name or a nickname is enough; the app never needs a legal
name, and does not ask for a birthdate.
Worth knowing, because of who is usually typing. A typed movement appears in your export only
through something logged with it, and a workout's name only once an athlete logs that workout; "How
it felt" does not, the athlete's name field does not (the export is filed under an id, not a name), the group's name does not,
and nothing else typed into the program builder does.

**Technical bits**: a sign-in cookie, a cookie holding your timezone, your theme choice in the
browser, and an identifier made by your device or by the app per logged item, per athlete added, per move of a workout, and, in the
program builder, per program, per workout, per copy and per exercise in a workout, so the same thing
is not saved twice. Each is a random-looking code that also shows when it was made. The database also keeps the time each thing was saved and, where it applies, when it was last
changed and hidden.

**What we never ask for**: no phone number, no address, no payment details, no location, and no date
of birth. **This app never asks you to type an email address, and no athlete's record contains one.**

_Signing in with Google is **how you get in**, since 1 November 2026._ Here is what
is honest about it, because the shorter version would not be:

- **Google tells Clerk your email address, your name and your profile picture** — that set comes with
  Google's basic sign-in and **cannot be narrowed**; it is the minimum Google issues to sign someone
  in, not a choice this app made.
- **This app reads which account signed in, and, while you have no group, your account record
  at Clerk.** Each time you open the app without a group, it asks Clerk for that record. It takes
  one thing from it: the email address you sign in with, and only when Clerk marks it verified, to
  compare with the address you were invited at. Clerk's answer also holds your name, your picture's
  address and any other email address on the account. The app uses none of those, and stores and logs
  nothing from the answer. Your name and picture are **never used and never stored** by this app, no
  athlete's record contains them, and nothing here can display a photo. What the database keeps is an opaque account identifier and nothing else (and,
  until you set up your group, the address you were invited at: see "If you were invited").
- **An athlete under 18 is never asked to sign in**, and never asked for an email address. Sign-in
  is for adults.

See "What changed on 1 November 2026".

### If you were invited

- **The email address you were invited at, so that you can set up your group.** When the
  maintainer invites you, that address is stored in the database with the date the invitation
  expires, so that signing in with it for the first time takes you to setup. Setting up your
  group removes the address in the same step; what stays is when the invitation was made, when it
  expired and when it was used, which group it set up, and the random-looking code made for that step. If you never set up, the address is deleted at a clean-up we run by
  hand each week, once 30 days have passed since the invitation expired. It is never in an export,
  and it is only ever an invited adult's.
- **Clerk holds it too, from the invitation.** The invitation is made at Clerk, which runs the
  sign-in, so Clerk has your address before you have an account, whether or not you ever sign in.
  If you never set up your group, the invitation is deleted at Clerk with the address here, at
  the same weekly clean-up, or at once if you ask. A sign-in account made from an invitation you never
  used stays at Clerk until you ask us to delete it.
- **What you write to the address under "Asking for anything"** stays in the maintainer's mailbox,
  a Gmail account, while you are in the beta, and is deleted when the beta ends or you leave. When
  a group or an athlete is deleted, any full copy we emailed and any message naming an erased
  athlete or carrying their numbers are deleted on the day of the deletion (for a group, the
  rest of its mail too), and the emails that confirmed the request once the restore point is
  deleted ("Deleting your data"). **If a deletion request is cancelled, withdrawn after an
  objection, or lapses, its emails are deleted at once**, any full copy we emailed, the messages
  telling the other admins and any reply included. **The emails about removing an adult from a group are kept as
  "How long we keep it" says.** If you never set up your group, the maintainer's invitation
  emails to you and your replies to them are deleted at the weekly clean-up that deletes the address
  you were invited at, unless you set up a group from another address we invited.

## Athletes aged 13–17

**Athletes under 18 do not have accounts.** An adult holds the login, and the profile tiles inside
the app are how you switch between athletes.

**But a teen tapping a tile is a teen using this app**, and in practice the athlete is usually the
one doing the logging; that is what it was built for. So:

- A group admin can export the data or have it deleted. Today every adult given a sign-in to
  the group is an admin, so a group can have more than one.
- The athlete types into the free-text boxes. Nothing filters what they write.
- **Please tell your athletes what is being recorded.** Their weight and their training are being
  kept, and they should know that.
- **The tiles are a convenience, not a lock.** An athlete who taps another athlete's tile can read
  that athlete's log, including their weigh-ins. If that matters in your group, it is the thing
  to know before you hand over the phone.

If you would rather an athlete's weight were not recorded at all, simply don't log it; everything
else still works.

## Who can see it

- **Your group**: anyone signed in to it, each with their own sign-in, sees every athlete's
  history in the app, weigh-ins included. Only a group admin can download an athlete's export.
- **The maintainer.** The person who runs the app has direct access to the database and can see
  everything in it. There is no technical barrier to that, and pretending otherwise would be false.
- **Everyone signed in to your group sees every program**: who is on each one, from which day
  and through which day, and, for each athlete, which programs they are on and which workouts were
  moved to another day, with the reason if one was picked. That includes an adult
  athlete's own programs. These are the same people who can already open every athlete's page.
- **Nobody else** — no page shows your data to anyone outside your group, there is no advertising,
  no analytics about you, and your data is never sold or shared for anyone else's purposes. Three
  pages can be opened without signing in — the landing page, this notice, and the sign-in screen — and
  none of the three reads your data.

**Honest limitations during the beta:**

1. ✅ **The shared access code is gone** (new in this version). Until now getting in took a code that
   everyone in the group typed, with no way to withdraw it from one person — rotating it meant
   everyone had to learn a new one. **Signing in with your own Google account is now the only way in**,
   so access is per-person for the first time. **Removing someone from the group stops them**: the
   app works out whose data you get from who you are. Ask, and we remove them. **Any admin can ask for another adult
   to be removed, and any adult can ask to leave.** We write to whoever asks at the address they sign in
   with, and go on once they reply from it. First we tell them who else will be told; in a group with two
   admins, the other will know who asked. We tell an adult who is removed the same day, and they can object;
   when an adult leaves or is removed, we tell the other admins. If the admin who joined later asks, the other is told first and can
   object. If neither admin joined first, if each asks to remove the other, or if the adult has asked for a
   deletion that is still open, nobody is removed until the maintainer has looked. An adult who asks to leave
   does not wait for any of these. A group's last admin is never removed, and cannot leave until another adult
   joins or the group is deleted. If the maintainer takes a removal back, every admin of the group is told
   first. **An adult who left or was removed can still ask for a full copy of their own record, or for it to be erased; it stays with the group unless it is erased.** ⚠️ **Removing someone
   hides their membership record rather than erasing it, so it keeps their account identifier and
   their 13+ statement until the whole group is deleted.** Their sign-in account at Clerk is theirs: **only they can ask for
   it to be deleted**, not the group on their behalf. Deleting it removes the account at Clerk;
   the hidden record keeps its identifier and their 13+ statement until that group is deleted. And signing in still does not mean the app records
   **who** did what. See the limitation below.
2. **Separating one group's data from another's is done in the parts that read your log** (new in
   this version): who you are signed in as decides which group's data the app will show you, and
   that is checked on every read and every write. ✅ **The list of exercise names is separated too**:
   every name the app supplies is written by the project, and the other names in your list were typed
   in your group, which no other group sees, except in the one case "Movement names" below
   describes, where a name can pass from one group's list to another's. **The
   beta still starts with a single invited family.**
3. **Anyone signed in to your group can see any athlete's full history in the app** — including
   an athlete tapping another athlete's tile — **and only a group admin can download it.** Today every
   adult given a sign-in to a group is an admin, so anyone signed in can still download; the
   limit applies once people can be invited as members. The tiles are a convenience, not a lock. What is new in this
   version is that getting in takes **your own sign-in and a membership in your group**, and
   nothing else opens the app.
   ⚠️ **Why that is still a limitation:** a membership is held by a PERSON, not by an athlete, so one
   membership opens every athlete in the group — and the app does not record who did what.
   Removing someone from the group is what closes it for them (limitation 1). Guard your Google
   account the way you would guard a password.

## Who else it passes through

Running the app means other companies handle some of your data. Each one, and what it gets:

| Who it reaches | What they get                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Neon**       | The database — **everything stored**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Vercel**     | Runs the app, so **everything you enter passes through it**. It also keeps request logs with your IP address, the time, and the page requested.                                                                                                                                                                                                                                                                                                                                                                              |
| **GitHub**     | Hosts the public source code, and its automation **holds the key to the live database** in order to apply updates.                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Sentry**     | Error reports when something breaks on the server. Deliberately built to carry none of your data — see below.                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Upstash**    | **The identifier of whoever is signed in**, briefly, to stop the app being hammered. A counter that expires in minutes. ✅ **It no longer receives your IP address at all** (new in this version): the IP was only ever used to stop someone guessing the shared access code, and there is no code to guess. No name, no email, and never any training or weigh-in data.                                                                                                                                                     |
| **Clerk**      | Runs the sign-in screen, and **sign-in is switched on**. Clerk holds your email address, your name, your profile picture, your Google account identifier and your sign-in sessions, and sees your IP address and browser on the sign-in screen and on every page once you are signed in (new in this version: no longer on the home page or this one, below). ⚠️ **And, if you joined the waitlist before it closed, your email address — no account attached to it**, on Clerk's page. Never any training or weigh-in data. |
| **Google**     | Provides the sign-in, and **it is the only sign-in method offered — so everyone who signs in goes through Google**. Google is told that you signed in to this app, and gives Clerk your email address, your name, your profile picture and your account identifier. Nothing about your athletes is sent to Google by the app or by signing in; the Gmail row below is a Google service too, and holds what that row says.                                                                                                    |
| **Gmail**      | The mailbox at the address under "Asking for anything": **what you write to it**, the maintainer's invitation emails, the emails about a deletion or a restore (confirming it with you, telling the group's other admins, and telling each adult athlete whose profile an admin's request would erase), the emails about removing an adult from a group, and about a copy of their record they ask for afterwards, and any full copy of your data we email you. Only the maintainer reads it.                                |
| **Anthropic**  | Only source code, and only when a code review is explicitly requested on a change. Never the database.                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Clerk also holds an invited adult's email address from the moment the invitation is made**, before any
account exists ("If you were invited").

**On error reports.** The app strips cookies, request bodies, form data, query strings and headers
before anything reaches Sentry, there is no error reporting in your browser at all, and no session
recording anywhere. The honest version is **"designed and tested to carry none of your data"**, not
"cannot" — an unexpected fragment in an error message is always possible.

One thing is sent on purpose: when a signed-in request asks for an athlete, a program, a workout or
a workout item that the app will not show it, or asks to rename a movement that is not in the group's
own list, the app sends Sentry a security event with that item's id and whether it belongs to another group. The id is a random-looking code that also shows when
the item was created. The event carries no name and nothing that was logged. This is how an attempt
to reach another group's data gets noticed.

The app also sends Sentry a report on purpose when setting up a group is refused, or when Clerk
cannot be reached to check an invitation. It has one fixed word saying which, the time, and the
technical details every report has (which page, which version of the app). It is built and tested to
carry no id, name or address.

**No tracking.** No advertising network, no analytics product, no social buttons, no third-party
fonts. ✅ **New in this version: opened directly, before you sign in, the home page and this page
load no Clerk code.** Your browser talks to this app, which runs on Vercel (above), and nothing else.
**Clerk's code loads when you open the sign-in screen, and on every page once you are signed in**,
from clerk.mat-plan.dev — Clerk's own servers, under a name on this app's domain — and opens a
connection to them, so Clerk sees your IP address and your browser there, and so does Cloudflare,
which Clerk puts in front of that address. Two edges, so this is exact: if you reach this page from a
signed-in page, Clerk's code is already running in your browser; and **if you are signed in, opening
any page directly, this one included, usually sends your browser briefly to Clerk to refresh your
sign-in** (Clerk then sees the address of the page you asked for). The "before you sign in" above is
the part that holds for everyone.

⚠️ **Until 2026-11-18 Clerk's code loaded on every page, including this one**, and an earlier
version of this paragraph wrongly said the sign-in screen was the only exception (checked against the
live site on 2026-11-03). That is fixed, not just disclosed.

Tapping **Continue with Google** then sends you to Google, which sees your IP address and browser
too. Nothing about your athletes, their training or their weight is ever involved in any of it, and
Clerk's own usage reporting is switched off in this app's code rather than left on by default.

## How long we keep it

| What                                                                      | How long                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Your training data                                                        | While you are using the app. Deleted when you ask, and we will ask you once when the beta ends.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **A workout moved to another day** (the move and its reason)              | Until the athlete, the workout, its program or the group is deleted. If it is put back on its own day, the reason goes at once, and the rest as "What gets logged" says. Database backups, below, hold it until they expire.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Something you "delete" in the app**                                     | ⚠️ **Hidden, not erased.** See below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| The timezone cookie                                                       | One year. ⚠️ The access-code cookie listed here previously no longer exists; a browser still holding one is cleared on its next visit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Your sign-in session** (a cookie, and the record at Clerk)              | Held by Clerk, not by this app. Its exact length is Clerk's setting and this notice does not yet state it — ask and you will be told. Signing out ends it immediately.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **A waitlist entry** (your email address, no account)                     | Held by Clerk. The sign-in screen no longer offers to join. One made before goes when your invitation does, or at a clean-up we run by hand every 30 days. Ask and it is removed sooner.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **The email address you were invited at**                                 | Until you set up your group, when it is removed. If you never do, at a weekly clean-up by hand once 30 days have passed since the invitation expired.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **The address of the admin who asked for a group's deletion**             | About 14 days: from the request until the restore point is deleted (the 7-day pause, then 7 days). Sooner if you cancel. Up to 7 days longer while our last check before the deletion waits for an answer; with none, the request lapses and the address goes. Longer while something on our side holds the deletion up, and, with no fixed limit, while an objection, or a question about who must be told, waits on the maintainer.                                                                                                                                                                                                                                                                                                                                                                                         |
| **Your 13+ statement** (which version you ticked, and when)               | Until your group is deleted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Your invitation at Clerk                                                  | Held by Clerk. If you never set up your group, deleted with the address you were invited at; ask and it is deleted at once. Once you have set up, Clerk's own setting decides — ask and you will be told.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| What you write to us (the maintainer's mailbox)                           | While you are in the beta. Deleted when it ends or you leave, except the emails about a deletion, kept until its restore point is deleted, or deleted at once, any full copy we emailed included, if the request is cancelled, withdrawn or lapses, and the emails about removing an adult from a group, deleted with the record of the removal, or at once if the request is refused or withdrawn, and the emails about a copy of their record an adult asks for after leaving, the copy included, deleted once they tell us they have it, or 7 days after we send it, whichever is first, or, if we send none, once the request is withdrawn or decided; while a request waits on the maintainer, they are kept until it is decided. If you never set up, the invitation emails and your replies go at the weekly clean-up. |
| Your theme choice                                                         | In your browser, until you clear it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| The signed-in account identifier, used for rate limiting                  | Minutes. ⚠️ No IP address is used for this any more.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Server error reports                                                      | 30 days                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Server request logs                                                       | 24 hours                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Database backups                                                          | Point-in-time recovery: 6 hours. A copy made before deleting data, or before changing the database's structure or the data in it, is kept at most 7 days (see below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A record of a deletion or removal you asked for                           | 7 days and 6 hours after it is carried out. No one's name, though a group's record holds an email address for about 14 days (above). Longer only in the cases under "Deleting your data".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **A record that an adult was removed from a group**                       | 7 days and 6 hours after the removal, so that restoring a backup can't let them back in, or longer while an objection to it waits on the maintainer or we are taking the removal back. It holds the date, the internal identifiers of the group and of their membership, whether they, another admin or the maintainer asked, and, if the removal cancelled a deletion they had asked for, which one, until everyone is told. No one's name or email address. If the removal is undone, it is deleted then.                                                                                                                                                                                                                                                                                                                   |
| An export you have downloaded                                             | Yours — we cannot keep or delete it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| The public source code                                                    | Permanently, including its history                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| A sign-in account kept after your group is deleted ("Deleting your data") | Held by Clerk until its holder asks for it to be deleted, or, for one that joined another group, until that group is deleted. Nothing else removes it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

⚠️ **Right now, "delete" means "hidden".** The app has no Delete button yet. You can **clear a
weigh-in or a wrestling practice** on today or yesterday (tap Change, empty the field, tap its Clear button): that
hides it, and the app **does not offer to put a cleared one back**, so re-enter the right number
instead. Anyone signed in to your group can clear any athlete's weigh-in or practice, and the app
does not record who did. A cleared one is not removed from the database, and it is **not in the
export** (ask for a full copy, below, and it is included). You can also **remove an extra** on
today or yesterday. That hides it, and **Undo** puts it back only until you add or remove another
extra, or leave or reload the page. After that the app does not offer to put it back, and one from
yesterday cannot be added again. **Undo** also can't put one back while the day already has 70 extras,
the most a day can hold. It stays hidden in the database, is **not in the export** (a full
copy includes it), and is deleted only when the athlete or the group is. Anyone signed in to your
group can add or remove an extra for any athlete, and the app does not record who did. Apart from a workout move that was put back ("What gets logged", above), the only ways anything comes out of the database today are deleting a whole athlete
or group, and asking for one program, workout or typed item to be removed. **Nothing else automatically removes a hidden row.** You should know that before you log
something you might regret.

**Clear this day.** On **today's** page, **Clear this day** hides every entry logged for that
athlete on that day, at once, after you type a word to confirm. Nothing is erased. Unlike a cleared
weigh-in or practice, a cleared day can be **put back**: a banner offers **Restore all** while that
day is today or yesterday, so a day cleared today can be put back until the end of tomorrow. After
that the entries stay hidden and out of the export; a full copy on request includes them, and
nothing short of deleting the athlete or the group removes them (though a cleared workout row
ticked again is written over, below). The offer survives a reload,
because nothing about it is held on your phone. Things worth saying plainly:

- **It hides from everyone in your group, not just from the person who cleared it.** Anyone
  signed in to your group can clear any athlete's day, and restore it, unless that athlete is
  archived. The app does not record who did either. ⚠️ Per-person sign-in is now the only way in,
  but the app records no author on an entry, so sign-in alone did not fix this.
- **A restore sometimes cannot bring an entry back**, when something has since been logged in its
  place, or, for an extra, when it would put the day over 70 extras; the app says so rather than
  failing quietly. And ticking a cleared workout row again writes
  the new numbers over the cleared ones.
- **Workout names, and any notes written with them, stay.** Clearing hides the day's entries, an
  entry's own note included. The workout's name, its superset names and any "how it felt" note stay
  with the day until the athlete or group is deleted.
- **Nothing is erased yet.** A cleared entry stays in the database, out of sight and out of the
  export, until a removal that runs a set number of days later is built.

There is still **no way to permanently remove one single logged item on demand**: the finest grain for
removing logs is an athlete. Ask, and that is done. (One program, workout or typed item can be removed
on request.) If a person's name was typed as a movement and your logs hold it, renaming the
movement in the app changes what the app shows, not the name your logs hold. An admin of your group
can ask, and it can be replaced with a neutral name on that movement and on your group's logs; the
logs themselves stay.
It is not done, and we tell you why, if the same words were also typed into a note or label on those
logs, or if the new name is already in use.

## Getting your data out

Open an athlete's page and use the export. **Only a group admin can download an export.** Today
every adult given a sign-in to a group is an admin, so this changes nothing for anyone yet; it
applies once people can be invited as members. Then an adult who is not an admin can ask for a copy of
**their own** data (below); a copy of an athlete under 18 goes only to an admin. Anyone signed in to the group
still sees weigh-ins and every other entry in the app. You get a zip of spreadsheet files, one per month: the
strength log, the bodyweight log and the check-ins: each practice's minutes, and the older check-ins
(habits, counts and any wake-up time, written as a time of day). A workout an
athlete logs from a program has one row per exercise in the strength log, with the **workout's name as
it was that day** and its targets. An extra has a row too, with no workout name and no target. **The athlete's name field is never written into the files**, and
the folders are named by an internal identifier, not by a person. A workout's name goes out exactly as
typed, and a typed movement name and a note on a logged entry or weigh-in go out in the file too, so a
name typed into any of them goes with it. One change is made on the way out: a value that starts with
=, +, -, @ or a tab gets a leading apostrophe, so a spreadsheet shows it as text instead of running it
as a formula.

**What the export does not yet include**, so you are not surprised: the group's name, the daily readiness colour, the "how it felt" notes, the per-athlete prescribed
targets, any workout moved to another day with its reason (what was logged goes out under the day it was done), the programs you build or copy, which program is a copy of the ready-made one, and who is on which program (only a workout's name and the targets of
an exercise an athlete logged, in the "prescribed" column, go out), whether each logged number was
typed, filled in or copied, and the name a movement had when it was logged, if your group has
renamed it since (the export uses its current name, in lower case with hyphens for spaces). The export covers your logged training; it is
not yet a complete copy.

**An archived athlete still exports.** Archiving hides an athlete from the picker; it does not hide
or delete anything they logged. A group admin finds their export on the **Group settings**
screen, beside their name. ⚠️ If an athlete has logged nothing at all, the app says so rather than handing you an empty
file — an empty zip looks exactly like a download that failed.

**If you want everything, ask** and you will be sent a full copy — including anything you have
cleared or hidden, which the export leaves out, and what Clerk holds about
your login: your email address, your name, your profile picture, your Google account identifier, and when
you signed in. An adult's copy includes their own 13+ statement (which version, its wording, and when
they ticked it), never another adult's. A full copy includes the workouts moved to another day and their
reasons, earlier moves included. **The full copy of an athlete 18 or older goes only to them.**
So if an admin asks for one, it leaves out every other athlete 18 or older, and we say which; an admin
can still export what those athletes logged, as above. And **export before you ask for a deletion**:
once an athlete is erased there is nothing left to export.

## Deleting your data

**Archiving an athlete is not deleting them.** It takes them off the picker so nobody taps their name
by mistake, and that is all it does: everything they logged is kept, their page still opens for anyone
**in your group** who has the link or who looks in Group settings, and an admin can still export them. **A group
admin archives an athlete; anyone signed in to the group can rename and restore one.** An archived
athlete is kept in full until you restore them, or until you ask us to delete them.

**Ask, and one athlete is erased.** Their profile, every session and set they logged, their weigh-ins,
readiness, the targets set for them, which programs they were on and when, and the record of each workout of theirs that was moved to another day are **permanently removed
from the database**. An admin of the group asks; or an adult athlete may ask about their own
profile, in which case each admin is told first but **none can cancel it**: only the adult can,
because it is their data. When an admin asks, whatever the athlete's age, every other admin of the
group is told the same day and can object, as for a group deletion; **when the athlete is
18 or older, they are told too**, at the address they sign in with, and can object the same way.
The same confirmation, 7-day pause and restore point as a group deletion apply, and "What
remains afterwards" below applies too. When an adult asks about their own profile, an admin
confirms, the same way as for a group, which profile is theirs, and the adult confirms twice,
once with the request and again just before the deletion, **at the address they sign in with**.
Their full copy goes only to that address. An admin asking to erase their own adult profile is
asking as that adult. **An adult with no sign-in to the group, whoever asks, cannot be told or
confirm this way, so the request waits on the maintainer**, who decides case by case before anything
happens. **An adult who left the group or was removed from it is the exception:** they can still ask about their
own record at the address they signed in with, and an admin who did not ask for the removal, or the
maintainer if there is none or we no longer hold who asked, confirms which profile is theirs. **For them, each admin is told first, even if they ask only for a copy, and the copy is sent once every admin has replied, or after 7 days. If any admin says the profile is someone else's, the request stops until the maintainer has looked.** What stays is the group's: the programs you built or copied, any name typed into a program, workout or
movement, including copies of that text kept on other athletes' logs, and every sign-in account; an
adult athlete can ask for their own account to be deleted as well. Any athlete can be erased on
request: every athlete in the app was added by someone using the app.

**Before anything is removed, we ask you about three things**, and remove each only if you say so:

- a program only that athlete was ever on;
- a workout copied out of such a program into another of your programs, which keeps its own copy of
  the instructions and targets and the name of the program it came from, so you can keep it, ask us
  to clear that name (we cannot do that yet: until we can, the name stays on the copy), or have the
  program it was copied into removed too;
- a movement your group typed that only that athlete's log, or a program you chose to remove,
  used.

A program another athlete has trained on is not removed, and we will tell you. **Nothing you answer
holds up the athlete's erasure.** A program you ask to have removed is removed right after it. If, in
between, another athlete starts on that program or logs against it, it is not removed, and we ask you
again; if you don't reply within 30 days, it is kept. If something on our side holds a removal up, we
may not be able to clear it ourselves. If it clears, we remove it then; after a week we ask you:
keep it, or wait 30 days more. If you don't reply within 30 days, it is kept, and after a wait we ask
you once more. A copied
workout or a movement you ask to have removed is removed afterwards too, as its own request (below).

**The record we keep of the erasure.** It holds **no names**: the athlete's internal identifier, the
internal identifier of the group the request came from, whether an admin or the adult athlete
asked, how we confirmed the request, the dates, whether a full copy was taken, whether the erasure has
been done, and the internal identifier of each program we asked you about with your answer (keep or
remove; never its name), and no login ids unless their account went too. If you withdraw the
request, or it is cancelled or lapses, it is deleted then, and the request's emails, any full copy
we emailed included, at once; while an objection (another admin's, or the adult athlete's) waits on
the maintainer, or a request waits on the maintainer before anything happens, it is kept; otherwise it is deleted 7 days and 6 hours after the erasure. Removing
a program keeps a record of its own: the internal identifier of the group and of each program
removed, and of each copied workout we kept with your answer, and whether it was removed. It is
deleted 7 days and 6 hours after the removal. If we had to ask you again, the record is kept until
you answer or the 30 days are up: if the program is then kept, the record is deleted straight away;
if it is removed, 7 days and 6 hours after that. If you chose to wait, the record is kept for the
30 days of the wait. If it still cannot be removed and we ask you once more, the record is kept until you answer; if you don't reply within 30 more days, the program is kept and the record is deleted. If you asked us to clear the name of the program a
kept copy came from, the record is kept until we have cleared it, and deleted 7 days and 6 hours
after that. We cannot clear it yet, so for now that record has no end date. If the copy is removed,
or you take the answer back, it is deleted then, or 7 days and 6 hours after the program's removal
if that is later; if your whole group is deleted, it is deleted with your group's own
record.

**A program (one you copied included), a workout or a movement you typed can't be deleted in the app, but any admin of the group
can ask and it is removed.** First we tell you which athletes it affects, and offer a change that
touches nobody's data instead: a rename where one is possible; for a program, taking everyone off it; for a workout, taking
it off the week. If an adult athlete is affected, they are told first, can't cancel it, and are sent their own copy of their record of being on it, their targets and any moves of its workouts; the removal waits until they confirm they have it, for at most 3 days. Otherwise it is removed with no waiting period. A copy of the whole database is saved just before the
removal and deleted 3 days later. It holds every group's data, so it is not a way to bring back what
you asked us to remove: **a removal cannot be undone.** That is one more reason we offer a change
that touches nobody's data first. When the removal is part of an athlete's erasure and comes within 4
days of it, no new copy is made: the one saved before the erasure already holds what is removed, and it is deleted 7 days
after the erasure.

The removal keeps a short record: the internal identifier of your group and of what was removed, and of each copy of it we kept, with your answer (and, for a rename, the new name), how we confirmed the request, your answers, whether the removal was carried out and on which database, how many adult athletes were told and when, and the dates, and no one's name. It is deleted 7 days and 6 hours after the removal, longer than that copy is kept, so that it outlasts every backup copy we keep that could still hold what was removed. If a workout or a movement is not removed because the data of an athlete in your group still refers to it, or one of your workouts still uses it, we tell you and ask you again; the record is kept until you answer, and if you don't reply within 30 days of that question, the workout or movement is kept and the record is deleted. If something on our side holds a removal up, the record is kept until that has cleared, which we may not be able to make happen ourselves; if it takes more than a week we ask you again whether to keep it or wait, and if you don't reply within 30 days of that question, it is kept and the record is deleted. If you choose to wait, we wait 30 days more; if it still cannot be removed then, we ask you once more, and if you don't reply within 30 days of that question, it is kept and the record is deleted. If you asked us to clear the name a kept copy of a removed program carries, the record is kept as the erasure section above describes.

What athletes logged keeps its names: a workout's name as it was on the day, the movement
names, the targets as they were prescribed and the name of a superset stay on their logs,
so a movement something logged still uses is not removed. For a movement your group has renamed,
the app shows its current name there, and the log still holds the old one. The athletes' record of
being on a removed
program, the targets set for them on it, and any moves of a removed workout or of a removed program's workouts, are deleted with it, and their logs no longer count toward that program or workout in a per-program report. How it is done is in the public
runbook, "Remove one program, workout or typed item on request".

Ask, and your group is deleted: every profile, every logged session, every set, every weigh-in,
every readiness note and your program — **permanently removed from the database**, not hidden. Your
sign-in accounts are deleted too, except in two cases. Such an account stays at Clerk as a sign-in
only (the details listed under "Who else it passes through") and holds none of your group's data:

- an account that has joined another group by the time we delete it, because that group
  signs in with it;
- the account of someone removed from your group before it is deleted, because they are not part
  of your request. They can ask us to delete it, at the address under "Asking for anything".

**Today, a deletion cannot be undone** ("What remains afterwards" says what is being built). So
the steps below stay in place:

- **Any admin of the group can ask, and we confirm it with the admin who asked, at the address
  they sign in with.** We write to that address and wait for a reply from it: not a reply to
  whatever message arrives, even one sent to the address below. This is to stop someone else having
  your group's data deleted. ⚠️ **Until you can ask in the app itself, that email is the whole
  check:** anyone who can read that admin's email could pass it, so guard it the way you would guard
  a password.
- **Every other admin of the group is told the same day,** at the address they sign in with:
  what was asked, the date, and that replying objects. We do not tell them who asked. **Each athlete
  18 or older who is not an admin is told the same way:** anyone listed as 18 or older, and anyone
  the admin who asked tells us has turned 18. An objection from any of them pauses the deletion and
  goes to the maintainer, who decides whether it goes ahead, with a new date, or is cancelled. Each
  of those athletes can also ask, before the date, for a full copy of their own record, sent only to
  the address they sign in with. If we cannot tell someone (an athlete 18 or older with no sign-in to
  the group, for example), the request waits on the maintainer, who decides before anything is
  deleted.
- **There is a 7-day pause** between confirming and deleting, so you can cancel. Nothing is removed
  during that window. **Just before the deletion we check with the admin who asked once more.** No
  answer is not a yes: if 7 days pass after that message without one, the request lapses, nothing is
  deleted, and we tell you. A restore point is cut immediately **before** the deletion and held for
  **7 days after** it — see "What remains afterwards".

**What remains afterwards, honestly:**

- **Database backups.** A point-in-time copy made before the deletion still contains the data until
  that window expires. We also deliberately hold a restore point for **7 days after** deleting, so
  that a deletion obtained with an admin's email could be put right for that admin; then it is
  deleted too. For a group's deletion, or an admin's request about any one athlete, the protection of every other admin, and of each athlete 18 or older it would erase, is the message they get on the day
  it is asked: object before the date. ⚠️ **Today we cannot
  use it to put a group back:** it is a copy of every group's data, so restoring it would also
  undo every other group's changes since it was made. Until a way to put back one group on its
  own is built and tested, the confirmation and the 7-day pause above are the protection. Once that is built, **a deleted group is put back within those 7 days only if the admin who
  asked for the deletion asks**: we confirm it at the address the deletion was confirmed at, exactly
  as for a deletion, and nobody else can ask. If that admin's sign-in was deleted with the group, we
  invite them again, and once they have signed in we confirm with them once more before access comes
  back. Only that admin's sign-in gets access back; anyone else gets access
  again only if that admin invites them. An adult athlete's own erasure stays erased if the group
  is put back. **The 13+ statement is not put back:** the admin is added back to the group by
  hand, and has no statement on record from then on. For now, a group that is put back does not get its
  workout moves back: each moved workout is due on its own day again, and its reason is not kept. What was
  logged on the day it had been moved to comes back, but the app can't change it. What is being built puts back a whole group, not one athlete.
- **A copy made before a change to the database.** Before some changes to the database's
  structure, or to the data already in it, we save a copy of the whole database, kept at most 7 days,
  and sometimes a second copy to try the change on first, deleted when that work is finished and
  never kept more than 7 days. Anything deleted or removed while such a copy exists (a group,
  one athlete, a program, a move that was put back) is still in it until that copy is deleted.
- **A short record of the deletion itself.** So that if a backup ever has to be restored, your
  deletion is applied again rather than quietly undone. It holds an internal identifier for your
  group, your login ids, which of them asked for the deletion and whether each was deleted or
  kept, whether an admin or the maintainer asked, how we confirmed the request, the dates, whether
  you took a full copy, and whether the deletion has been done — **no names**. It also holds **the
  email address of the admin who asked** (which may contain a name), because a restore is confirmed
  there; it is removed from the record when the restore point is deleted, about 14 days after the
  request, or longer in the cases "How long we keep it" lists. If your group is ever put back, the record also holds when
  and how that was asked and confirmed, and which backup it was restored from. It is kept outside
  the source code and the database. It is deleted **7 days and 6 hours** after the deletion (or
  after your group was put back): by then we have deleted the restore point, and the database
  provider's own point-in-time history reaches back only 6 hours. If you cancel before we have changed anything, the record is deleted then; if you cancel after that, it is kept until the backup made for the deletion is deleted, plus 6 hours. Either way, and when a request lapses, the request's emails are deleted at once.
- **Server logs** at Vercel, and **error reports** at Sentry, for their retention periods. Neither
  should contain your data, but logs record that requests happened, and Vercel's request logs keep the
  address of an athlete's page (it carries their internal identifier, not a name) for 24 hours.
- **Movement names.** Every name the app supplies is written by the project. The other names in your
  list were typed in your group (with the one exception below): a name that is not already in
  the list is stored as your group's own, and it is deleted with your group. Each log
  keeps the name the movement had when it was logged. If your group renames one, the app and the
  export use the current name; the old name stays on the log, and is in a full copy but not in the
  export. An admin of your group can ask us to replace it
  on your group's logs; "How long we keep it" above says how, and when we can't. No other group sees a
  name you typed, with one exception: if, through a fault in the app, another group's records
  use one of those names, that group may keep the name, so its records still read. We tell you
  before we start deleting your group; the name may stay even if you then cancel. Nothing else you wrote goes with it. Please type only the name of an exercise there, **never a person's name or
  anything personal.**
- **A sign-in account kept for one of the two reasons above** — a sign-in only, at Clerk, with none
  of your group's data. It stays until its holder asks for it to be deleted.
- **Any export you downloaded.** That copy is yours and outside our reach.
- **The public source code.** The project is open source. Some early test data — including two
  children's first names — was committed to it before this review, and **removing a name from the current code does not remove it from the history**. A data correction
  from the same period also keeps a few record identifiers, and the times some weigh-ins were saved. That is being worked on, and it is a permanent
  limitation of having built this in the open.

## Asking for anything

To get a full copy of your data, delete your group, correct something, or ask a question:
**write to matplandev@gmail.com.** Any address you write from reaches us. An admin's request to
delete a group or one athlete, or to put a group back, is confirmed at the address that admin signs in with,
so writing from that one is quickest; an adult athlete asking about their own record confirms as
"Ask, and one athlete is erased" says. Please
**do not**
post a request publicly — not in a GitHub issue or anywhere else on the open internet — because it
would put your group's details on a permanently archived, searchable page.

## About this notice

**This is not legal advice**, and it is not a lawyer's document. It is an honest description of how
this app handles data, written by the person who runs it, reviewed against the actual code rather than
from memory. Every factual claim here traces to a cite in
[data-inventory.md](./data-inventory.md) in the public source.

Bodily measurements of someone under 18 may count as health data under some laws, with obligations this notice
does not attempt to describe. **If you need that answered, it needs a lawyer, and this document is not
one.**

**Reviewed in full against the code and signed off by the maintainer (the household operator),
2026-10-26. Re-reviewed 2026-11-05** against the retirement of the shared access code, which changed
who can get in, what Upstash is sent, and what a refused sign-up leaves behind. **Re-reviewed
2026-11-19** against the export becoming the household owners' and its rate limit, and against
Clear this day _(both accepted with the 2026-11-26 sign-off)_. **2026-11-20:** "How it felt" removed from
the text-box list, which no page renders any more _(the maintainer approved it)_, and so was the old box for typing a movement's name. The Clear this day bullet's heading now says "workout names, and any notes written with them" _(the maintainer approved it)_.
**2026-11-26:** re-reviewed against the fresh start: the starting household's erasure, the separated list
of movement names, and the athletes and household that are no longer an exception _(the maintainer
read and approved it)_.
**Signed off for Beta 0 by the maintainer (the household operator), 2026-11-26**, after
the fresh start, covering every re-review above.
**2026-12-01:** "Technical bits" now says the database keeps the time each thing was saved and, where it applies, last changed and hidden _(the maintainer approved it)_. A deletion request is confirmed on the email thread the signed consent form was exchanged on, not "the channel your invitation came through": invitations now come from the sign-in provider, and replies to them are not known to reach anyone. A request may still arrive at the address under "Asking for anything". An adult athlete asking about their own profile confirms from the address they first wrote from, twice, and the owner confirms which profile is theirs. "Everything here is entered by you" now excepts what is recorded automatically. The household's name is said to be "Home" until setup asks for one _(maintainer, 2026-12-01)_.
**2026-12-10:** re-reviewed against the deletion record's new format and the restore it serves: every record of a deletion or removal is kept 7 days and 6 hours, the household's record says which sign-in signed the consent form, who may ask for a deleted household to be put back once that is built, and that today a deletion cannot be undone. Later the same day: everything about a person in the record kept when one athlete is erased is listed, the 3-day copy after removing one program, workout or movement is said not to be a way to undo it, and the contact address and this section now come before the change history _(the maintainer approved it)_.
**2026-12-11:** re-reviewed against the database's new place for an invited adult's email address, held until they set up their household, and the stores outside the app an invitation brings: the invitation at Clerk, the signed consent form in Google Drive, the maintainer's mailbox, and how long a waitlist entry is kept; a consent form for a household never set up is deleted, with its emails, when the invited address is _(the maintainer approved it)_.
**2026-12-11:** re-reviewed against keeping a program removal's record until a kept copy's "clear the name" answer has run, rather than deleting it 7 days and 6 hours after the removal; the choice to clear that name is listed, with the fact that we cannot do it yet. Nothing new is kept in that record. The household's deletion record now says whether the signer or another owner asked, and a household is put back only for a deletion the signer asked for _(the maintainer approved it)_.
**2026-12-12:** re-reviewed against removing one workout or one movement you typed by a checked script rather than by hand: its record lists your household's internal identifier, each kept copy with your answer, whether the removal was carried out and on which database, and how many adult athletes were told and when, and it is kept while the removal waits on you (at most 30 days after we ask again) or on us (until we have fixed that; after a week we ask again). Still no one's name _(the maintainer approved it)_.
**2026-12-13:** re-reviewed against the copies of the whole database made before a change to its structure or to the data in it: the one kept at most 7 days in case the change goes wrong, and the one made to try the change on first, deleted when that work is finished and never kept more than 7 days. These copies were already being made; the notice now lists them. Neither is a new kind of data, and only the provider that already holds the database holds them _(the maintainer approved it)_.
**2026-12-14:** re-reviewed against closing the waitlist: the sign-in screen no longer offers to join it, and an entry made before it closed is removed under the same rule.
**2026-12-16:** re-reviewed against setting up a household: while you have no household, the app asks Clerk for your account record and uses one thing from it, your verified sign-in email address, to compare with your invitation; nothing from the answer is stored or logged. Your name and picture are now said to be never used rather than never read, because they arrive in that answer.
**2026-12-16:** re-reviewed against how long a removal held up on our side can wait: after a week we ask you to keep it or wait; a wait lasts 30 days, then we ask once more, and with no reply within 30 days it is kept and its record deleted. We no longer say we will fix what holds it up. Nothing new is kept.
**2026-12-17:** re-reviewed against the script that sends invitations and writes the invited address: if you never set up your household, your invitation at Clerk is now deleted with that address, at the weekly clean-up or at once if you ask, where before this notice did not say how long Clerk kept it; and a sign-in account made from an invitation you never used is now said to stay at Clerk until you ask.
**2026-12-17:** re-reviewed against mat-plan being for people 13 and older, with accounts for adults only, and against confirming a deletion or a restore with the owner who asked, at the address they sign in with. The signed consent form, its email thread and its Google Drive row are gone: none was ever stored. Every other owner is told of a deletion the same day and can object; a deletion whose last check goes unanswered lapses; the asking owner's address is kept about 14 days; and each adult's 13+ statement is listed, with the two kinds of adult who have none on record.
**2026-12-17:** re-reviewed against erasing an adult athlete's profile: an owner's request is now told to the adult as well, at the address they sign in with, and they can object; an adult's own request is confirmed at their sign-in address, no longer at "the address they first wrote from", and an adult with no sign-in, whoever asks, waits on the maintainer; and a cancelled, withdrawn or lapsed request's emails, any full copy we emailed included, are deleted at once. Nothing new is kept.
**2026-12-18:** re-reviewed against where the 13+ statement is kept: two fields on each adult's membership of a household. Nothing in the app writes them until the setup screen asks, and nothing reads them. A removed member's hidden record keeps the statement until the household is deleted; a household put back after a deletion does not get it back; a full copy carries only your own.
**2026-12-18:** re-reviewed against deleting a whole household that has adult athletes: each athlete 18 or older who is not an owner is now told the same day, as the other owners are, and can object; one with no sign-in to the household makes the request wait on the maintainer, and the asking owner's address is kept while it waits. Nothing new is stored. The settings screen is named as the app now names it, and the line on exporting says what an export before a deletion is for.
**2026-12-21:** the notice now says "group" and "admin" where it said "household" and "owner", as the app's screens do. Nothing about what is stored, who can see it, how long it is kept or who may ask changed. The other dated lines in this section and the change history below keep the words they were written in.
**2026-12-23:** re-reviewed against the setup screen asking for the 13+ statement: the setup screen now makes a group only with the tick, and which version was ticked, and when, is stored in the two fields that were already there for it. No new kind of information is stored.
**2026-12-23:** re-reviewed against the setup screen going live: an invited adult now types the group's name, which no screen shows, the export leaves out and only we can change; and a refused setup, or a failed check with Clerk, sends Sentry a report with one fixed word.
**2026-12-24:** re-reviewed against renaming a movement your group added: any signed-in member can do it, past days and new exports then use the new name, and the old name stays on what was already logged, where an admin can ask us to replace it. A refused rename can send Sentry that movement's id. No new kind of information is stored.
**2026-12-29:** re-reviewed against extras going live: an exercise can be logged outside the program and
removed. A removed one is hidden, with a short Undo. No new kind of information is stored.
**2026-12-29:** re-reviewed against copying a ready-made program: anyone signed in to a group can copy Daily Five into it, and the app keeps which program is that copy. That mark says nothing about any athlete.
**2026-12-29:** re-reviewed against moving a workout to another day: the app stores the move and a reason if one is picked. A move put back on its own day is the first thing about an athlete that the app deletes by itself.
**2026-12-30:** re-reviewed against removing an adult from a group: a short record of the removal and the emails about it are kept, for the times in "How long we keep it". The script that removes an adult is not built yet, and no such record is written until it is.
**2026-12-30:** an extra can now record a distance, with the unit you pick.
**2026-12-31:** re-reviewed against removing an adult from a group: a short record of the removal and the emails about it are kept, for the times in "How long we keep it". The script that removes an adult is now built.
**Previously re-reviewed 2026-11-03** against the sign-in claims, after sign-in went live on
1 November 2026 — one of the triggers this notice sets for itself below, which had fired and not been
answered. **Re-reviewed again 2026-11-04** against the household-scope change: the app now works out
whose data you get from who you are, which made three of the limitations under "Who can see it" out of date in the
direction of understating what the app protects.

**This notice must be reviewed again when** a new company starts receiving data, a retention period
changes, a new kind of information starts being stored, sign-in goes live, or anything is made
publicly visible. The engineering triggers are in [data-inventory.md](./data-inventory.md).

## What changed on 31 December 2026

- **"Ask, and we remove them" now says who may ask for an adult to be removed, who is told, and what an adult who left
  or was removed can still ask for.**
- **When an adult is removed from a group, we keep a short record of it** for 7 days and 6 hours,
  or longer in the cases "How long we keep it" gives, and the emails about it until that record is deleted. "How long we keep it" says what the record holds.

## What changed on 30 December 2026

- **When an adult is removed from a group, we will keep a short record of it** for 7 days and 6 hours,
  and the emails about it until that record is deleted. "How long we keep it" says what the record holds.
- **An extra can now record a distance.** It is stored with the unit you pick, and it goes out in the
  export.

## What changed on 29 December 2026

- You can log an **extra**, an exercise that is not in the program, for today. The app stores what
  you type for it, and it goes out in the export.
- You can remove an extra, today or the day after. Removing hides it; it is deleted only when the
  athlete or the group is.
- **A day holds at most 70 extras for each athlete.** While it is full, **Undo** and **Restore all**
  cannot put another one back; it stays hidden. A removed one does not count.
- **Your group can copy a ready-made program, Daily Five,** and change the copy. The app keeps
  which program is that copy. The export leaves out both the program and that mark; a full copy on
  request has them. Once an athlete logs its workout, the workout's name and targets go out with
  their log, as for any program.
- **A workout can be moved to another day,** with a reason picked from a short list. Everyone in your
  group can see the move and its reason. If it is put back on its own day, the reason is erased.
- **The export leaves moves out;** a full copy on request has them.

## What changed on 24 December 2026

- **Anyone in your group can now rename a movement the group added.** Past days and new exports use
  the new name.
- **The old name is not erased by a rename.** It stays on what was already logged, and in a full
  copy. An admin of your group can ask us to replace it.

## What changed on 23 December 2026

- **An invited adult can now set up their group in the app,** and types its name. The name is stored
  until the group is deleted. No screen shows it yet, and the export leaves it out.
- **The setup screen now asks for the 13+ statement,** and makes no group without the tick. It stores
  which version you ticked, and when, as this notice already said it would.

## What changed on 22 December 2026

- **When you log a set with its reps left empty, the app can now copy the reps of an earlier set
  that day,** and it records that the number was copied and from which set. The day page says
  "copied" under the number, or names the set while that set still shows the same reps. It is kept,
  shared and deleted with the set it describes. The export does not include it; a full copy on
  request does.

## What changed on 21 December 2026

- **"Household" is now "group", and "owner" is now "admin",** the words the app's screens use.
  The meaning is the same: who can see what, who can export, who may ask for a deletion and who is
  told have not changed. The dated entries below keep the old words, and so do the engineering
  documents this notice links to and the database.
- **"A group of exercises done together" is now "a superset",** as the day page calls it, so that
  "group" means only the people who share a log.
- **"Family" is now "group"** where it meant the people who share a log.

## What changed on 18 December 2026

- **Where the 13+ statement is kept now exists:** two fields on each adult's membership of a
  household. Nothing fills them until the setup screen asks, and nothing in the app shows them.
- **Removing someone keeps their 13+ statement** with their hidden membership record, until the
  whole household is deleted, as it already kept their account identifier.
- **A household put back after a deletion does not get its owner's 13+ statement back.** The owner
  is added back by hand, so they are now named among the adults with no statement on record, and
  "before the app can do that itself" is gone: a put-back owner is always added by hand.
- **A full copy on request includes your own 13+ statement**, and never another adult's.
- **When an owner asks to delete the whole household, each athlete 18 or older who is not an owner is
  told too,** the same day, at the address they sign in with, and can object, which pauses the
  deletion until the maintainer decides. They can ask for a full copy of their own record before the
  date. Until now only the other owners were told.
- **A full copy an owner asks for leaves out every other athlete 18 or older,** and we say which. It
  holds more than an owner can export, so each of those athletes can ask for their own, at the
  address they sign in with.
- **If we cannot tell one of them, the request waits on the maintainer** before anything is deleted,
  and the address of the owner who asked is kept while it waits.
- **"Household settings" is now "Group settings",** the name on the screen.
- **An archived athlete can still be exported.** A line that could be read as saying otherwise is
  gone.

## What changed on 17 December 2026

- **mat-plan is for people 13 and older, and only adults (18 or older) have accounts.** "Who it is
  for", a new section, says so. Each athlete is now described as 13–17 or 18 or older, not as a
  child or an adult. Still no age and no date of birth.
- **Each adult ticks one statement when they set up or join a household**, and we store which
  version they ticked, and when. Adults in a household set up before the statement existed, and an
  adult we add to a household by hand, have none on record. If we learn an athlete is under 13, we
  erase that athlete and tell the household's owners.
- **The signed consent form is gone, and so are its rows.** No form was ever kept, so nothing in
  Google Drive is deleted; Google Drive is no longer listed.
- **A deletion or a restore is confirmed with the owner who asked, at the address they sign in
  with,** not on a consent form's email thread. Every other owner is told the same day and can
  object, which pauses the deletion until the maintainer decides; the same holds when an owner asks
  to erase any one athlete, and, when that athlete is 18 or older, they are told too and can object (below). For an
  adult athlete's own request each owner is told, but nobody can object: only that adult can cancel it. If our last check before a
  deletion goes unanswered for 7 days, the request lapses and nothing is deleted. Only the owner who
  asked can have a deleted household put back.
- **The address of the owner who asked is kept about 14 days**, in the record of the deletion, until
  the restore point is deleted, and longer in the cases listed there. It is listed under "How long we keep it".
- **"Children" is now "Athletes aged 13–17".** The tiles are still a convenience, not a lock.
- **When an owner asks to erase an athlete 18 or older, that adult is told too,** at the address
  they sign in with, and can object, which pauses the erasure until the maintainer decides.
- **An adult asking to erase their own profile confirms at the address they sign in with,** not at
  "the address they first wrote from", and their full copy goes only there. An owner asking to erase
  their own adult profile is asking as that adult. An adult with no sign-in to the household, whoever
  asks, waits on the maintainer, who decides case by case.
- **The emails of a deletion request that is cancelled, withdrawn after an objection, or lapses are
  deleted at once,** any full copy we emailed included.

## What changed on 16 December 2026

- **Setting up your household reads your sign-in email address from Clerk.** While you have no
  household, the app asks Clerk for your account record each time you open it, and uses one thing from
  the answer: the email address you sign in with, when Clerk marks it verified, to check it against
  the address you were invited at. Nothing from the answer is stored or logged.
- **Your name and picture are now said to be "never used", not "never read".** They are part of
  Clerk's answer, so the app receives them; it uses neither and stores neither.
- **A wait on a held-up removal now lasts 30 days.** If a program, workout or movement you asked us
  to remove cannot be removed for more than a week because of something on our side, we ask you to
  keep it or wait. A wait lasts 30 days; if it still cannot be removed, we ask you once more, and if
  you don't reply within 30 days, it is kept and the record of the request is deleted. We no longer
  say we will fix what holds it up: sometimes we cannot, and then it is kept.

## What changed on 14 December 2026

- **The waitlist is closed.** The sign-in screen no longer offers _"Join waitlist"_. Getting an
  account is by invitation only.
- **If you joined the waitlist before it closed, Clerk may still hold your email address**, under
  the same rule as before: it is removed when your invitation goes out, and otherwise at a clean-up we
  run by hand every 30 days. You can ask to be taken off it sooner: write to the address under
  "Asking for anything".
- **If you are not invited and try to sign in,** Google's consent screen still comes first. Once you
  agree on it, Clerk is given your email address, your name, your profile picture and your Google
  account identifier, and only then is the sign-in refused. That was true before the waitlist opened.
  We do not yet know whether Clerk keeps a record of a refused sign-in. If you want one deleted,
  write to the address under "Asking for anything", and we will tell you what we found either way.

## What changed on 13 December 2026

- **Copies of the database made before a change to it are now listed.** They are kept at most 7
  days, and a copy made only to try the change on is deleted when that work is finished. These
  copies were already being made; the notice now lists them.

## What changed on 12 December 2026

- **Removing one workout or one movement you typed now keeps its record while it waits on you.**
  If an athlete's data in your household still refers to it, it is not removed: we ask you again,
  and the record is kept until you answer, at most 30 days after we ask (before, it was deleted at
  once). If something on our side holds it up, the record is kept until we have fixed that, where
  before it was deleted at once. The record now also lists your household's internal identifier and
  whether the removal was carried out and on which database, and the notice now lists the count of
  adult athletes told, which it already held. Still no one's name.
- **For a set logged from a program, the app now records whether each number was typed or filled in
  from the program's target.** It is worked out from what was sent, never asked for, and nothing
  about the person is inferred from it. It is kept, shared and deleted with the set it describes.
  The export does not include it; a full copy on request does.

## What changed on 11 December 2026

_(The consent-form parts of this section were superseded on 17 December 2026: no form was ever kept,
and a deletion is confirmed with the owner who asked. The text is left as published rather than
rewritten.)_

- **If you are invited, the database now has a place for your email address**, so that your first
  sign-in takes you to set up your household. Setting up removes it; if you never do, it is deleted
  at a weekly clean-up by hand once 30 days have passed since the invitation expired. Nothing is
  stored there until invitations are sent this way.
- **Clerk holds an invited adult's address from the invitation**, before any account exists. This
  was already true of every invitation; the notice now says so.
- **Your signed consent form, kept in Google Drive, and the mailbox you write to are now listed**
  under "Who else it passes through", with how long each is kept. If you never set up your
  household, your form and its emails are deleted when the address you were invited at is.
- **A waitlist entry now has a stated rule:** it is removed when your invitation goes out, and
  otherwise at a clean-up we run by hand every 30 days. Before, this notice said how long was not
  yet stated.
- **The record of removing a program is kept longer when it is still waiting to clear a name.** If
  you asked us to clear the name of the program a kept copy came from, the record is kept until we
  have done it, rather than deleted 7 days and 6 hours after the removal. We cannot clear names yet.
  This also applies to answers given since 10 December 2026. Nothing new is kept in it.
- **When you are asked about a copied workout, you can ask us to clear the name of the program it
  came from.**
- **The record of a household's deletion now says whether the adult who signed the consent form or
  another owner asked for it.** Only a deletion the signer asked for can be put back, at the
  signer's request.

## What changed on 10 December 2026

_(The consent-form parts of this section were superseded on 17 December 2026, as above.)_

- **Every record of a deletion or removal is now kept for the same time: 7 days and 6 hours after
  it is carried out, then deleted.** For removing a program, a workout or a typed movement on its
  own, that is **about four days longer** than before (it was 3 days); for a household or an athlete
  it is about the same as before, now stated exactly. A record still waiting on your answer is kept
  while it waits, as before. The record of removing a program, a workout or a typed movement on its
  own was not listed before; it now is, under "Deleting your data".
- **The record of a household's deletion now says which sign-in signed the consent form, whether
  each sign-in was deleted or kept, and whether the deletion is done.** If the household is ever put
  back, it also says when and on which email thread that was asked, and which backup it was restored
  from.
- **A deletion still cannot be undone.** We now say how putting a household back will work once it
  is built: within the 7 days the restore point is held, only the adult who signed the consent form
  can ask, confirmed on that form's email thread, and only their sign-in gets access back. It will put
  back a whole household, not one athlete.
- **The record kept when one athlete is erased has not changed; the notice now lists everything in
  it about a person.** It
  also holds how we confirmed the request, the dates, whether a full copy was taken, and whether the
  erasure is done. The notice had left these out.
- **Removing one program, workout or typed movement cannot be undone, and the notice now says so.**
  The 3-day copy was called a restore point; it was never a way to bring back one family's removal.
  Nothing about the copy changed.

## What changed on 9 December 2026

- **Removing a program alongside an athlete is built, so nothing holds up an athlete's erasure.** A
  program you ask to have removed when an athlete is erased is removed right after the erasure, or,
  when an adult asked for their own erasure, once you have answered. If, in between, another athlete starts on it or logs against it, it is not removed
  and we ask you again; with no reply within 30 days, it is kept.
- **Removing a program keeps a short record of its own,** with the internal identifiers of your
  household, the programs removed and any copied workout we kept with your answer. No names. It is
  kept until the restore window covering the removal has passed.

## What changed on 7 December 2026

- **Erasing one athlete: asking to remove a program at the same time can hold up a child's erasure,
  never an adult's own.** "Deleting your data" says we ask, before an athlete is erased, about a
  program only they were on, a workout copied out of it, and a movement only they used, and remove
  each if you say so. Removing the program is not built yet. If the household owner asked for the
  erasure, as for every child, and you ask for the program to be removed, the athlete is not erased
  until it can be, and we tell you; or you can keep it for now and ask for it to be removed
  afterwards, so the athlete's data goes at once. If an adult asked to erase their own profile, it
  goes ahead whatever you answer, and a program you ask to have removed is removed afterwards. A
  copied workout or a movement is removed after the athlete is erased, as its own request, and holds
  nothing up.
- **The record of an athlete's erasure holds three more things:** the internal identifier of the
  household the request came from, whether the owner or the adult athlete asked, and the internal
  identifier of each program we asked you about, with your answer. No names. While an erasure
  waits, that record is kept for as long as it waits; if you withdraw the request, it is deleted
  then.

## What changed on 6 December 2026

- **Deleting your household says which sign-in accounts are kept.** Until now this notice said every
  sign-in account is deleted with the household. Two are kept: one that has joined another household,
  and one of someone removed from your household before it is deleted. See "Deleting your data".
- **A movement name another household's records already use may stay with that household.** "Movement
  names" said every name your household typed is deleted with it, and that no other household sees
  it. Such a name can stay: if, through a fault in the app, another household's records use it, that
  household may keep it when yours is deleted. We tell you first.
- **Only the person removed from a household can ask for their sign-in account to be deleted.** "Honest
  limitations during the beta" used to say a household could ask for that too. It cannot: the account
  is that person's, not the household's.

## What changed on 26 November 2026

**The app was started fresh.** On the maintainer's decision, the household the app started with, and
everything logged in it, was erased; the adults' sign-in accounts were kept and joined to a new, empty
household, so nobody had to sign up again. Before that, each athlete's data was offered as an export.
The app was not paused, so anything logged after that export and before the erasure was erased too,
and for that time a signed-in adult had no household to open; the restore point holds it. That restore
point, from just before, is held for 7 days and then deleted. The old list of movement names went
with it: every name the app supplies is now written by the project, and the only other names in a
household's list are ones it typed itself. So the two limitations about shared
names are gone, and the athletes the app started with are no longer an exception to erasure.

## What changed on 20 November 2026

_(This section describes what was true on 20 November 2026. The notes and names it mentions were
erased with the starting household on 26 November 2026.)_

**"How it felt" and the box for typing a movement's name are no longer listed as text boxes.** No
page shows either any more. A note or a movement name typed there before is still kept with its
workout, as "How long we keep it" says. A movement you add in the program builder is still named by
what you type, and is still in that list.

## What changed on 19 November 2026

**Clear this day is in the app.** On today's page, it hides every entry logged for an athlete that
day, after you type a word to confirm, and **Restore all** puts them back while the day is today or
yesterday. Anyone signed in to the household can do either. Nothing is erased; see "How long we
keep it" above.

**Removed two notes that said no page logged a workout yet.** The day page has logged workouts since
an athlete could be put on a program, so a workout logged there is kept and exported as this notice
describes.

**Only a household owner can download an athlete's export.** Any other sign-in is refused the
download, and the export link is not shown to it. Everyone signed in to the household still sees
every athlete's history in the app, weigh-ins included. Today every adult given a sign-in to a
household is its owner, so nobody's access changes yet: this is a rule that now exists, for when
people can be invited as members. An adult member exporting their own data is planned for later.
**The export is also rate-limited per signed-in person**, with room to export every athlete of a full
household before deleting anything.

## What changed on 5 November 2026

_(The waitlist half of this section was superseded on 14 December 2026, when the waitlist closed — see
the section of that date. The text is left as published rather than rewritten.)_

**The shared access code is retired.** Until now getting into the app took two things: this
household's access code AND a sign-in. The code is gone, and **signing in with your own Google
account is the only way in**. Nothing else opens the app. This supersedes the paragraph below, which
said both were required "until the code is retired in a later release" — this is that release.

**Upstash stops receiving your IP address.** It was only ever used to count failed guesses at the
shared code, briefly, and there is no code to guess. Upstash now sees only the identifier of whoever
is signed in, for the same few minutes, to stop the app being hammered. That is a reduction in what
one of our processors is given, so it is recorded here rather than only in the source.

**There is now a waitlist, and joining it stores your email address.** The sign-in screen offers
_"Want early access? Join waitlist"_. ⚠️ **That link leaves this app.** It opens a page at
accounts.mat-plan.dev, run by **Clerk** — it is on a sub-domain of this app's
address, so it looks like us, but it is theirs, and it does not carry a link to this notice. If you
submit your address there, **Clerk stores it**, and we can see it. Nothing else is asked for and no
account is created.
**How long Clerk keeps a waitlist entry is Clerk's setting, and this notice does not yet state it —
ask and you will be told.** It is not guessed at here. **You can ask to be taken off the list at any
time**, whether or not you were ever invited: write to the address under "Asking for anything".

**Signing IN still needs an invitation, and Google's consent screen comes first.** Google's screen
appears **before** this app checks whether your address was invited — so an address that is then
refused has already passed its email address, name and profile picture to Clerk. That part is
certain: it follows from the order the two screens run in. ⚠️ **What we do not yet know is whether
Clerk keeps a record of a refusal**, and this notice will not guess. If it does, you can ask for it
to be deleted, and we will tell you what was found either way.

## What changed on 1 November 2026

_(This section describes what was true on 1 November 2026. The access-code half of it was superseded
on 5 November 2026, and what it says about the waitlist on 14 December 2026, when the waitlist closed —
see those sections above. The text is left as published rather than rewritten.)_

**Sign-in with Google is switched on.** You sign in with your Google account, and you **also** need
this household's access code — both are required until the code is retired in a later release. Clerk
holds your account and your sign-in sessions; Google tells Clerk your email address, your name, your
profile picture and your Google account identifier. What each of them holds is listed in the table
above. Nothing about your athletes is sent to either of them.

**How your agreement is recorded.** Getting an account is still by invitation, so the record of who
was asked, and when, is the invitation itself — this app does not store a separate consent timestamp.
⚠️ **Joining the waitlist is not that**: it is you asking us, not us asking you, and the only record
of it is the address Clerk holds.
⚠️ **This paragraph used to end _"if you would rather not have an account, say so and the shared code
keeps working for you"_, and that stopped being true on 1 November 2026.** An adult now needs a Google
account to get in; there is no longer a way in with the access code alone. (A child still never signs
in — they use a device an adult has already unlocked.) If you would
rather not have one, the honest answer is that the app cannot be used without it — which is a
limitation you should hear before you start, not at the door.
