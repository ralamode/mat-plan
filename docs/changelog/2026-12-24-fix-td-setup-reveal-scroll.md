# After a failed group save, the setup page no longer scrolls back to something that was already off screen

- When creating a group fails and the adult has already moved on, the setup page scrolls to the
  message, then back to whatever has focus, so that it stays in view too.
- It scrolled back even if what had focus was already off screen. At 200% text on a phone, with focus
  on the privacy link further up, that moved the page towards the link and could leave both Create and
  the message below the screen.
- The page now scrolls back only if all of what has focus was on screen before the message appeared.
  Focus itself still does not move, and the words and what is saved are the same.
- If it was all on screen but does not fit together with the message, it is still the one kept in view.
