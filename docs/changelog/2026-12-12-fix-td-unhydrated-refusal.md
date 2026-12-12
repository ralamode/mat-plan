# Adding or renaming an athlete before the page has loaded keeps what was typed when it is refused

- **Who it affects:** a parent on a slow phone who taps Add or Save before the page has finished
  loading, and is told no (a name already on the list, a blank name, a full household, or a name
  changed on another device).
  - Before, the refusal came back as a blank add form with no message, or a rename form showing
    the stored name again. The duplicate warning could not show at all.
  - Now the form comes back with the name still typed and the kind still chosen, the warning or
    message shown, and focus on it, so it is in view on a small screen. When the page finishes
    loading, focus stays where the parent put it, and a screen reader hears "Not saved. Check the
    message on this form." instead.
  - Restore, tapped from that warning before the page loads, now says whether it worked, at the top
    of the page, with a link onward.
  - Checked in Chromium; iOS Safari, VoiceOver and TalkBack still need a check on a device.
- **For people working on the code:** the add and rename actions echo the typed text on six named
  refusals (`ActionState.typed`), and never on a refusal that must match the signed-out answer.
  `app/p/[profileId]/use-arrival-focus.ts` is the shared focus and announcement half.
  [Plan](../plans/td-unhydrated-refusal.md); `docs/tech-debt.md` keeps the device check.
