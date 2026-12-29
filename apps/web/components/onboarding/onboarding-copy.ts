import {
  ADD_ATHLETE_COPY,
  APP_NAME,
  opensInNewTab,
  PRIVACY_LINK_LABEL,
  SIGN_OUT_COPY,
} from '@/lib/constants';

/** How a save whose answer never came is told: it may have landed, so never "couldn't save". */
const notConfirmed = (tries: number) =>
  tries === 1 ? 'Couldn’t confirm this saved.' : `Not confirmed after ${tries} tries.`;

/**
 * **The onboarding screens' words** (BETA1-G1 chunk 0 PR 9, P36): lane O's module. The setup and
 * starter screens (chunk 5a) add theirs here; "Home", the setup field's initial value, is
 * `HOUSEHOLD_DEFAULT_NAME` (`@mat-plan/shared/values`), not a key of this module.
 */
export const ONBOARDING_COPY = {
  /** O2: the starter's card. */
  tryStarter: 'Try the starter',
  /**
   * O2's line about who wrote the starter, and the two beside it. ⚠️ **Never "not by AI":** the
   * prototype's `first.starterHint`, `starter.listLine` and `starter.written` said so, and the
   * starter was drafted with AI help (spec § Delta 2, item 3; plan P35). `noLoads` answers whether AI
   * picked a weight.
   */
  aiLine: 'Drafted with AI help; every rep checked by a person.',
  noFailure: 'No set ever goes to failure.',
  noLoads:
    'A starter carries no weights. Any target weight is typed by someone in your group, on your own copy, never by AI.',
  /** O2: the starter's action, and what it says once the household has a copy (a link to it). */
  makeCopy: 'Make an editable copy',
  alreadyHave: 'You already have a copy',
  /**
   * O-8: the starter screen (lane O's plan § O-8), from the accepted prototype's `starter.*` where
   * it was true. ⚠️ **Never "Nobody is put on it"** (the prototype's `starter.copyHint` and
   * `starter.copied`): the plan ships that line only once the contract owner confirms the starter's
   * writer assigns nobody, and chunk 2w's `copyStarter` has not been written.
   *
   * ⚠️ **Two lines here say what the programs lane's words say** (`copying` and `failed` are
   * `COPY_COPY`'s in `components/program-builder/builder-text.ts`; the workout line is
   * `./starter-text.ts`'s). A lane may not import another lane's file (`test/lane-imports.test.ts`),
   * so they are written again until a shared home holds them (a Tech-Debt (Beta 1) row); a change
   * to one is a change to both.
   *
   * 🔴 **This module stays free of the `@mat-plan/shared` barrel**: the setup screen, a client
   * component bound for `/p` (a `client-routes-are-zod-free.test.ts` root), imports it. So no
   * `@/lib/date` here.
   */
  starter: {
    readOnly: 'Read-only: make a copy to change anything.',
    /** True of any copy: its workouts are new rows of the household's own program. */
    copyHint: 'The copy is an ordinary program of yours, and it never changes if the starter does.',
    /** The program page's arrival message after a first copy. */
    copied: (name: string) => `${name} copied. It’s yours to edit.`,
    openCopy: 'Open your copy',
    /**
     * The arrival message after "Open your copy": nothing was made (K11), and the copy may have
     * been renamed since, so it neither says "copied" nor names the starter.
     */
    opened: 'Your copy of the starter. It’s yours to edit.',
    /**
     * `limit_reached`. Which cap `copyStarter` checks is chunk 2w's to name (`owed.test.ts`), so
     * the words name the household's programs without a number; re-read when 2w names it.
     */
    full: 'The group can’t take another program, so nothing was copied.',
    copying: 'Copying…',
    /** Every other refusal, a lost response and an unknown word. */
    failed: 'Couldn’t copy it. Try again.',
  },
  /**
   * O-6: the setup screen (lane O's plan, `beta1-g1-5a-onboarding-and-ops.md` § O-6), from the
   * accepted prototype's `setup.*` where it was true. 🔴 **The privacy lines are the notice's, each
   * named by its section in `docs/privacy/notice.md`**: a change to the notice re-reads them, and
   * a line here never says more than the notice does. `setup-screen.test.tsx` pins the facts that
   * matter most (weigh-ins, the app's copy of the invited address, everyone using a phone signed in
   * to the group) and that none says only the group can see.
   */
  setup: {
    heading: 'Set up your group',
    next: 'Needed: a group name and a tick, then one athlete. Everything after that is optional.',
    privacyHeading: 'Privacy notice',
    privacy: [
      /**
       * "What we store", "Technical bits", the "Signing in with Google" bullets and "Who else it
       * passes through" → Clerk (the prototype said the app keeps the email; the notice says Clerk
       * does, with the name and profile picture Google gives it, and this app keeps an opaque
       * account id). "Your … from your Google account" so no one reads the picture as a child's.
       * No reasons for moving a workout: nothing stores one, and the notice does not list one.
       * Owed back, with the notice's line, by the first writer of `workout_moves.reason` (chunk 1
       * migration (c)). The 13+ statement's version and time: "Who it is for".
       */
      'The app keeps what your group enters: names, whether each athlete is 13–17 or 18 or older, programs, what was logged and weigh-ins. Clerk, which runs sign-in, keeps your email address, name and profile picture from your Google account. The app also keeps which version of the statement below you ticked, and when.',
      /**
       * "If you were invited" and the retention table's "The email address you were invited at":
       * setup clears the admission's address in the write that makes the group
       * (`packages/db/src/writers/setup/setup-household.ts`). "The app’s copy", because Clerk keeps
       * the invitation, with the address, after setup (the notice's "Your invitation at Clerk").
       */
      'Creating the group deletes the app’s copy of the address you were invited at.',
      /**
       * "Athletes aged 13–17": "a teen tapping a tile is a teen using the app"; "Who can see it".
       * "Everyone using it" is the decided wording (13+ item 5).
       */
      'Everyone using a phone signed in to this group can see every athlete’s history, each other’s weigh-ins too.',
      /** "Who can see it" → "The maintainer" (never a person's name: the repo is public). */
      `The person who runs ${APP_NAME} can also see everything in the database.`,
    ],
    /**
     * The notice's link. A new tab, so the typed name and the tick are still here afterwards. One
     * string, the hint inside the link: the link is `inline-flex`, which drops the space before a
     * separate element, and text outside it is missed by someone moving from link to link.
     */
    privacyLink: opensInNewTab(PRIVACY_LINK_LABEL),
    nameLabel: 'Group name',
    /** No screen shows the name yet, so the hint promises nothing about who sees it. */
    nameHint: 'A label for your group, such as Home.',
    /** Under the 13+ statement's box, always shown: the add-athlete form's own line. */
    statementHint: ADD_ATHLETE_COPY.audience,
    /**
     * Create with the box unticked. A condition, not an order: it is also all this screen says to an
     * adult who cannot tick the statement truthfully.
     */
    statementRequired: 'A group can be set up only if this is true. If it is, tick the box.',
    create: 'Create group',
    creating: 'Creating…',
    /**
     * Below Create in the server's HTML, seen only if the page is still not ready some seconds on: its
     * scripts are slow, or never came. True of both, so it says to wait first.
     */
    notReady:
      'This page hasn’t finished loading, so Create doesn’t work yet. Wait a little, or reload. Reloading clears the name and tick.',
    nameInvalid: 'Give the group a name.',
    /** The day page's words for a write that did not land (`day-copy.ts`), with the way forward. */
    retry: 'Couldn’t save. Try again.',
    /** From the second failure in a row: the count makes each one differ, seen and heard. */
    retryAgain: (tries: number) =>
      `Couldn’t save after ${tries} tries. Check the connection and try again.`,
    /**
     * The same failure, under the name field for someone typing there. It names the group, so it does
     * not read as a problem with the name, and stays on one line at 360px, so a repeat moves nothing.
     */
    retryAtName: 'Couldn’t create the group. Try again.',
    retryAgainAtName: (tries: number) => `Couldn’t create the group after ${tries} tries.`,
    /**
     * The same two places once any answer never came: the group may exist, so neither says it does
     * not. The line under the field names the group, or it would read as about the name, and stays on
     * one line at 360px like the two above.
     */
    unsure: (tries: number) =>
      tries === 1
        ? `${notConfirmed(tries)} Try again.`
        : `${notConfirmed(tries)} Check the connection and try again.`,
    unsureAtName: (tries: number) =>
      tries === 1
        ? 'Couldn’t confirm the group saved. Try again.'
        : `Group not confirmed after ${tries} tries.`,
    /**
     * After an answer that never came, while the name in the box is not one that was sent: a retry
     * answers with the group an earlier send made, name and all. `names` are those sent, unanswered
     * and not in the box; it claims no order. `tries` 0: the note alone, with no failed save on screen.
     */
    mayExist: (names: readonly string[], tries: number) => {
      const quoted = names.map((name) => `“${name}”`);
      const last = quoted.pop();
      const listed = quoted.length > 0 ? `${quoted.join(', ')} or ${last}` : last;
      const note = `The group may already exist as ${listed} and keep that name.`;
      if (tries === 0) return note;
      return `${notConfirmed(tries)} ${note} Try again.`;
    },
    /**
     * A tab left open across a deploy: no retry from it can work. It makes no claim about the group,
     * which an earlier send whose answer was lost may have created.
     */
    outOfDate: 'This page is out of date. Reload it. The name and tick won’t be kept.',
    reload: 'Reload',
    /** Under the name field, when the message below the button says more than one line there can. */
    seeMessage: 'See the message below Create.',
  },
  /**
   * Add an athlete, while the group has none (archived ones count): the page setup leads to.
   * A state, not "just created", so it is true for someone who arrives later too.
   */
  firstAthlete: {
    /** The page's name first, so a cut-off tab still names the page. */
    title: `${ADD_ATHLETE_COPY.pageHeading}: your group is set up`,
    line: 'Your group is set up. Next, add someone you train, or yourself.',
  },
  /**
   * O-6: household settings' Help section (the prototype's "Help → Feedback", O5). 🔴 **Never the
   * address itself**: it lives once, in `docs/privacy/notice.md` → "Asking for anything", and a second
   * copy here would drift from it. The link opens the notice at that section (`NOTICE_CONTACT_ID`);
   * the sentence still names it, so a reader who lands there knows which heading they are under.
   */
  help: {
    heading: 'Help',
    feedbackBefore:
      'Questions, feedback, or a request about your data: write to the address in the ',
    feedbackLink: 'privacy notice',
    feedbackAfter: ', under “Asking for anything”.',
  },
} as const;

/**
 * AUTH-1 1c-2 — the screen for "this request resolves no household". Moved here from
 * `lib/constants.ts` by BETA1-G1 chunk 0 PR 9 (P36): its readers are this folder's components and
 * `app/p/page.tsx`.
 *
 * 🔴 **Every line is true for ALL FIVE causes, and that is the design constraint, not a compromise.**
 * `householdState()` returns `'none'` for: an unseeded deploy (today); the table not existing yet;
 * a signed-in parent with no membership (after 1c-4); **the maintainer before the claim correction
 * has run**; and — the likeliest cause on a phone — **the wrong Google account**, where a parent with
 * a personal and a work account signs in with whichever one the browser was already in.
 *
 * A copy that named one of those would be false for the other four. The maintainer's cases (an
 * unseeded deploy, a missing table, the pre-correction window) are served by `scope_outcome` in
 * Sentry and by the runbook — **not by a line on a family's screen**. So: one cause-free string,
 * telemetry carries the cause, and `householdState()` stays deliberately coarser than the five
 * states it collapses.
 *
 * 🔴 **The reader's question is "where is my kid's data?", not "what is a household?"** This screen
 * opens with three statements of absence in a row (heading, subhead, `what`), so `what` has to close
 * by scoping them to the ACCOUNT. *"There is nothing to show"* is a claim about the world; the true
 * claim is about this account, and the reader is one clause away from understanding they are at the
 * wrong door rather than at an empty cupboard. _(UX panel F6, 2026-10-28.)_
 *
 * Statements of fact, never imperatives — the `PICKER_EMPTY_COPY` / `SIGN_IN_COPY` family, including
 * **`SIGN_IN_COPY.notYet`**'s idiom for a capability that is not switched on. ⚠️ Named explicitly
 * because the picker had a `notYet` of its own until PROF-1 a-1u, and "its" read as that one.
 */
export const NO_HOUSEHOLD_COPY = {
  /**
   * Replaces `PICKER_COPY.subhead`: "Tap your name to start logging." has no object here.
   * ⚠️ **No "yet."** It promises the state resolves on its own, which is false in the wrong-account
   * case — that account is never linked, however long the reader waits.
   */
  subhead: 'Nothing is linked to this account.',
  heading: 'No group for this account',
  /** Before the signed-in address (`signed-in-as-line.tsx`): which account "this account" is. */
  signedInAs: 'Signed in as',
  what: `A group is where ${APP_NAME} keeps a set of athletes and their logs. This account isn’t in one, so this screen has nothing to show. That is about the account, not about anyone’s training history.`,
  /**
   * Shown to every reader, always, in the same words: on this screen a failed read at the sign-in
   * service and a plain "no" look alike (`getSetupEligibility`), so it neither says the check failed
   * nor that one ran, and it says nothing of an invitation. ⚠️ **Setting up only, never "or see a
   * group":** a failed read cannot hide a group that exists, and that would send a wrong-account
   * reader round a loop.
   */
  checkAgainHint:
    'If you expected to set up a group here, a check may not have finished. Try once more; if this screen comes back, read on.',
  checkAgain: 'Check again',
  /**
   * The only cause the reader can fix alone.
   * ⚠️ **Predicated on the ACT, not on owning accounts.** "If you have more than one Google account"
   * is true of most adults, so it never goes quiet. "If you signed in with Google" self-disables for
   * anyone who did not — which, before `1d`, was every reader, because they arrived through the
   * access gate without touching Google.
   * ✅ **The control exists from 1c-3, and from `1d` signing out of Clerk is the whole story** —
   * there is no second cookie left to govern access. Until then it would have been a control that
   * does not do what it says, which is what parked the lock-device PR (#303).
   * ⚠️ **Conditional, never "the fix"** (PR 9, the Codex read W26): the invited address can show this
   * same screen too, when its only admission is a join one.
   */
  wrongAccount:
    'If you signed in with Google and the invitation went to a different address, this may be the wrong account: sign out and sign back in with that one.',
  /**
   * Says plainly that the screen cannot add the account, which is what stops a parent hunting for a
   * control that does not exist, and names a place to ask (BETA1-G1 chunk 0 PR 9; contract-refresh-3,
   * maintainer-confirmed 2026-12-04). ⚠️ **It promises nothing:** a join-only admission cannot be
   * added, and the invited address can show this same screen, so the privacy notice's address is a
   * place to ask for help, not a way in. It replaced "replying to the invitation reaches them": a
   * reply to Clerk's automated invitation is not known to reach anyone (`docs/runbooks.md`).
   * ⚠️ **It must never name the maintainer** (AGENTS.md → "No personal names"; the repo is public).
   * The notice carries the address: `nextLink` opens it at "Asking for anything"
   * (`NOTICE_CONTACT_ID`), as settings' Help does (`help` above), so the reader need not find the
   * footer's link and scroll to it. In three parts for that link; the sentence is unchanged.
   */
  nextBefore: 'Otherwise, ask for help at the address in the ',
  nextLink: 'privacy notice',
  nextAfter: '. Adding an account is done by hand, and nothing on this screen can do it.',
  /**
   * The line under Sign out on this screen, in place of `SIGN_OUT_COPY.consequence`, whose "the Google
   * account linked to this group" names a group this reader does not have (Tech-Debt (Beta 1) rank 173).
   * The first sentence is that line's, true in every state. The second is the one fact the body lacks:
   * signing out of the app leaves the browser signed in to Google, so the next "Sign in with Google" can
   * pick the same account again. ⚠️ **It never says "sign in with a different account":** whether Google
   * offers a choice is the browser's state, which no screen here can see (auth-1c-3b plan, open
   * question B3), and `wrongAccount` above is the conditional advice, which this must not repeat without
   * its condition. Chosen by the UX lens before the build (2026-12-22).
   */
  signOutConsequence:
    'Signing out ends this session on this device. It doesn’t sign you out of Google.',
} as const;

/**
 * The line under Sign out on `/p`: the no-group screen's own, or `SIGN_OUT_COPY.consequence` in the
 * picker's two other states. A function so the branch has a test (`/p` is an async Server Component).
 */
export function signOutConsequence(noHousehold: boolean): string {
  return noHousehold ? NO_HOUSEHOLD_COPY.signOutConsequence : SIGN_OUT_COPY.consequence;
}
