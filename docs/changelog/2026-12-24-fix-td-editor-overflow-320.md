# The workout editor fits a small phone with the text size doubled

- On a 320px phone with the browser's text at 200%, the workout editor was 416px wide and scrolled
  sideways. The buttons that join and split supersets, "Save workout" and "Keep editing" now wrap
  their words instead of running past the screen. At normal text size they look the same.
- Linking or unlinking a superset no longer shifts the card's contents sideways at 200% text.
- The browser test for this screen measured before the larger text had finished growing, so it
  passed or failed by luck. It now waits, and also covers the question asked before discarding changes and a
  360px phone.
