# The Settings screen's name is written once in the app's copy

- **Who it affects:** no one using the app; every word on screen is unchanged. It is for whoever
  next renames the Household settings screen.
- **What changed:** the screen's name, "Household settings", was typed out three times in
  `apps/web/lib/constants.ts`: the screen's heading, the picker's link to it, and the add form's
  sentence for a Restore that failed before the page loaded ("…restore them from Household
  settings."). The two others now read the heading's value, so a rename reaches all three. The
  failed-Restore sentence sits directly above a link titled with that heading; renaming one without
  the other would have sent a person to a screen by a name it no longer has.
- **Test:** the add form's failed-Restore test checks that the sentence names the screen in its
  link's own words.
- **Roadmap:** nothing moves.
