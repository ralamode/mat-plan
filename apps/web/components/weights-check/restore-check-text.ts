import { WEIGHTS_CHECK_HEADING } from './weights-check-heading';

/**
 * **The words of Restore's weight check** (chunk 9 plan P10), and the row it opens in. Two screens
 * say them: Group settings, which has the lists, and "Add an athlete", which only points there. Here
 * for the same two reasons as `weights-check-text.ts`: no lane's directory, and no zod. Both load
 * this with the page, so the words only the lists say are in `restore-list-text.ts`.
 */

/** An athlete's row in Group settings: where focus goes, and where "Add an athlete" links. */
export const athleteRowId = (publicId: string) => `athlete-${publicId}`;

export const RESTORE_CHECK_COPY = {
  /** While the check's code loads and the first Restore is on its way. */
  wait: (name: string) => `Checking ${name}’s weights…`,
  /** The code didn't load, so nothing was sent. A reload helps when a new version replaced the file. */
  loadFailed: (name: string) =>
    `Couldn’t load the weight check. ${name} is still archived. Tap Restore to try again, or reload the page if it keeps failing.`,
  /** The lists' heading, which takes focus. It names the athlete: their row may be off screen above. */
  heading: (name: string, changed: boolean) =>
    changed
      ? `${WEIGHTS_CHECK_HEADING.changedSince} ${name} isn’t restored yet.`
      : `${name} isn’t restored yet. ${WEIGHTS_CHECK_HEADING.title}.`,
  /** "Add an athlete" has no lists: it says why nothing changed, and links to where they are. */
  stillArchived: (name: string) =>
    `${name} is still archived. Some of their programs’ weights need a check first.`,
  /** Its polite line when focus was elsewhere at load: a pointer to that block, not a failure. */
  checkMessage: (name: string) => `${name} is still archived. Check the message above the form.`,
  checkInSettings: (name: string, settings: string) => `Check ${name}’s weights in ${settings}`,
} as const;
