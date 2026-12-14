# A screen reader says "Loading…" when a program page is slow to open

- **Who it affects:** anyone using a screen reader who opens Programs, or one program, on a slow
  connection.
  - Before, the programs pages' loading frame held a hidden "Loading…" that was never read aloud: a
    live region only speaks when its text changes, and this text arrived with the frame. The person
    heard nothing until the page landed.
  - Now the frame uses the same status line as the athlete pages and Household settings: once it
    has shown for a second, the app's one loading region says "Loading…", and it goes quiet again
    when the page arrives. A load under a second still says nothing extra. Nothing on screen changes.
  - The announcement's unit test now lists every loading frame by its path, Household settings'
    included, and fails when a `loading.tsx` exists that the list does not name: the programs frame
    was missed because the list was typed by hand.
