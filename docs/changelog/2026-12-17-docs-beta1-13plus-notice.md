# The privacy notice says mat-plan is for people 13 and older, and drops the consent form

- **Who it affects:** everyone who reads the privacy notice, in the app at `/privacy` or in the
  repository, and every invited household. Nothing else in the app changes.
- **What changed:**
  - A new "Who it is for" section: everyone is 13 or older, and only adults (18 or older) have
    accounts. Each adult ticks one statement when they set up or join a household, and its version
    and time are kept. It names the two kinds of adult with no statement on record, and says an
    athlete found to be under 13 is erased.
  - "Children" becomes "Athletes aged 13–17". An athlete is described as 13–17 or 18 or older,
    not as a child or an adult.
  - The signed consent form, its email thread and its Google Drive row are gone. No form was ever
    kept.
  - A deletion or a restore is confirmed with the owner who asked, at the address they sign in
    with. Every other owner is told the same day and can object, for a household and for an
    owner's request about one athlete aged 13–17 (not an adult athlete's own). An unanswered last check lets
    the request lapse. That owner's address is kept about 14 days, and the notice says so.
  - The tester guide's "Before you start" and "Leaving" sections follow the same changes. The
    deletion runbook's hold on outside households' requests, which waited on this notice, is
    lifted.
- **Test:** the in-app notice is regenerated from `notice.md`. One depth probe in
  `notice-content.test.ts` is repointed from the old "Children" sentence to the same sentence in
  its new wording.
- **Privacy:** the data inventory removes the Drive and form rows and adds a row for the 13+
  statement, which is not stored yet. It records the maintainer's dated search of Drive and the
  mailbox (no signed form stored) and their statement that no production profile is under 13, and
  what is still owed: the under-13 erasure route (13+ PR 6).
- **Roadmap:** nothing moves; this is the 13+ direction's notice PR.
