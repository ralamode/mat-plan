# The "Couldn't save" message's focus outline is no longer cut off at the bottom of the screen

- **Who it affects:** someone using a keyboard, or Windows' high-contrast colours, when setting up a
  group fails to save with the Create button at the bottom of the screen.
  - Before, the page scrolled just far enough to show the message, so its bottom edge sat on the
    screen's edge and the outline drawn around it when it takes focus was cut off there.
  - Now every notice of this kind stops 16px short of the screen's bottom edge, as it already did at
    the top. On the other screens that show one (adding or renaming an athlete, the day page), a
    notice already within 16px of the bottom edge moves up by the difference in Chromium.
- **Tests:** the setup screen's bottom-edge browser test now expects the message to stop at its
  scroll margin, and that margin to clear the high-contrast outline; it fails on the old code.
