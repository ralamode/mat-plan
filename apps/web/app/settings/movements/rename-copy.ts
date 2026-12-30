import { CUSTOM_ITEMS_LINK, SETTINGS_HEADING } from '@/lib/constants';
import { quote } from '@/lib/i18n/plural';

/**
 * Every sentence of the screen where a group renames an exercise it added (`MOV-1`; the moments and
 * why each says what it does: `docs/plans/beta1-g1b-chunk-8-catalog.md` → "8.6's screen").
 *
 * Two rules hold across them. **No sentence says the old name is gone**: what is already logged keeps
 * it. **No refusal says who changed a name**: it can be the reader's own save whose answer was lost.
 */
export const RENAME_COPY = {
  // The way in, on Group settings.
  settingsHeading: 'Exercises',
  settingsLink: `${CUSTOM_ITEMS_LINK.title} ›`,
  settingsLinkHint: CUSTOM_ITEMS_LINK.hint,

  back: `← ${SETTINGS_HEADING}`,
  heading: CUSTOM_ITEMS_LINK.title,
  /** Always on the page, outside any form, because it links away from it. */
  keptNameBefore:
    'Renaming changes the name the app shows. Anything already logged still has the old name in our records. If that name was private, a group admin can ',
  keptNameLink: 'ask us to replace it',
  keptNameAfter: '.',
  empty:
    'When someone adds an exercise with + New item in a program, it shows here so you can fix its name.',

  inLogs: 'In your logs',
  libraryMatch: (name: string) =>
    `The app’s list also has ${quote(name)}. Use that one in new workouts.`,

  rename: 'Rename',
  renameFor: (name: string) => `Rename ${name}`,
  field: 'New name',
  hint: 'Everyone in your group will see the new name, on past days and in new exports too.',
  save: 'Save name',
  cancel: 'Cancel',

  // Refused before or by the server, under the field.
  blank: 'Give it a name.',
  invalid: 'That name wasn’t accepted. Check it and try again.',
  catalogName: (taken: string, own: string) =>
    `The app’s list already has this as ${quote(taken)}. To use that one, open the workout, remove ${quote(own)} and add ${quote(taken)}. Past days keep ${quote(own)}. Or choose a different name here.`,
  nameTaken: (taken: string) =>
    `That reads as ${quote(taken)}, a name your group already used. Choose a different name.`,

  // Between the field and Save.
  retry: 'Couldn’t save the name. Try again in a minute.',
  lost: 'We can’t tell if the name was saved. Try again, or cancel to see the current name.',

  // On the card.
  stale: (typed: string) =>
    `${quote(typed)} was not saved. This name had already changed since you opened it. The latest is showing now.`,

  // The line above the list.
  saved: (from: string, to: string) => `Changed ${quote(from)} to ${quote(to)}.`,
  undoFor: (from: string) => `Undo renaming ${from}`,
  undone: (name: string) => `Changed back to ${quote(name)}.`,
  notFound: 'That exercise isn’t in your group’s list any more. Nothing was saved.',
  /** The same, where an earlier answer was lost or a save landed: something may have been saved. */
  gone: 'That exercise isn’t in your group’s list any more.',
  // An Undo's own lines: `from` is the name it changes, `to` the name it changes it back to.
  undoRetry: (from: string, to: string) =>
    `Couldn’t change ${quote(from)} back to ${quote(to)}. Try again in a minute.`,
  /** Also after a `retry`, when an earlier try got no answer: that one may still have landed. */
  undoLost: (from: string, to: string) =>
    `We can’t tell if ${quote(from)} was changed back to ${quote(to)}. Try Undo again.`,
  undoStale: (from: string, to: string) =>
    `Couldn’t change ${quote(from)} back to ${quote(to)}. The name has changed again since. The latest is showing now.`,
  undoTaken: (taken: string, current: string) =>
    `Couldn’t change it back: ${quote(taken)} already uses that name. It is still called ${quote(current)}.`,
  undoRefused: (from: string, to: string) => `Couldn’t change ${quote(from)} back to ${quote(to)}.`,
} as const;
