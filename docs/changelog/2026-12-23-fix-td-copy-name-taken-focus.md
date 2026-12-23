# "Copy to…" moves focus to the Name field each time the other program refuses the name

- Copying a workout into another program that already has one with that name adds a Name field to the
  dialog, with the reason on it. Focus was sent there on the next animation frame, which on a busy
  phone could come before the field was on screen; focus then stayed on Copy. It now moves once the
  field is there, on the first refusal and on every later one.
- Sending the same refused name again now announces the reason again. The old line used to stay in
  place, so a screen reader had nothing new to read.
