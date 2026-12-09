import { APP_NAME } from '@/lib/constants';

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
    'A starter carries no weights. Any target weight is typed by someone in your household, on your own copy, never by AI.',
  /** O2: the starter's action, and what it says once the household has a copy (a link to it). */
  makeCopy: 'Make an editable copy',
  alreadyHave: 'You already have a copy',
  /** O-6: the setup screen. Its heading is the one key chunk 0 PR 13 adds (P77); O-6 adds the rest. */
  setup: { heading: 'Set up your household' },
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
  heading: 'No household for this account',
  what: `A household is the group ${APP_NAME} keeps one family’s athletes and their logs in. This account isn’t in one, so this screen has nothing to show. That is about the account, not about anyone’s training history.`,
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
   * `SiteFooter` renders on this page and links `PRIVACY_PATH`, and the notice carries the address.
   */
  next: 'Otherwise, ask for help at the address in the privacy notice. Adding an account is done by hand, and nothing on this screen can do it.',
} as const;
