# A test covers the Search key on a phone in "Add an extra"'s movement picker

- When the picker offers only movements already in the list and nothing matches, pressing Search on
  a phone puts the keyboard away so the full movement list beneath can be seen. No test covered that
  case, so removing it would have left a phone user's list hidden behind the keyboard unnoticed.
- The new test presses Enter on a touch screen with nothing matching and checks the keyboard goes
  away, the picker stays open and nothing is picked; with a mouse, focus stays in the search.
- No product code changed.
