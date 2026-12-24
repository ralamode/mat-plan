# The movement search box's hint is no longer cut off at large text sizes

- The hint inside the search box is now "Search", on the day page's Add an extra and in the workout
  editor's Add items. On the day page the old hint, "Search movements", was cut off on a narrow phone
  with text at 200% and on a page zoomed to 200%. The editor's "Search items" is also too long for the
  box at 320px, but was not seen cut: at that text size the editor's sheet is wider than the screen.
- Screen readers still hear the full name, "Search movements" or "Search items".
- The search box that can also create a movement, which no screen uses today, now says "Find or add"
  and is named "Find or add a movement". It was named "Search movements", which left out the adding.
- A browser test checks that each hint fits the box at 320px and 360px with 200% text, and at 195px.
