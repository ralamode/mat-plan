# The movement search box's hint is no longer cut off at large text sizes

- The hint inside the search box is now "Search", on the day page's Add an extra and in the program
  editor's Add items. The old hints ("Search movements", "Search items") were cut off on a narrow
  phone with text at 200%, and the first one on a page zoomed to 200% as well.
- Screen readers still hear the full name, "Search movements" or "Search items".
- The search box that can also create a movement, which no screen uses today, now says "Find or add"
  and is named "Find or add a movement". It was named "Search movements", which left out the adding.
- A browser test checks that each hint fits the box at 320px and 360px with 200% text, and at 195px.
