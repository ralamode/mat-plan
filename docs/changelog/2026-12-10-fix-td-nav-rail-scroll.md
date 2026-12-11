# The side list of athletes stays where it was when you switch athlete on a laptop

- **Who it affects:** a parent on a laptop in a household with enough athletes that the side list
  scrolls (about nine or more on a 1366×768 screen).
  - Before, every switch redrew the list at the top: a parent who scrolled down to athlete 12 and
    clicked it saw the list jump back, with the athlete they had just opened out of view, twice (on
    the loading screen, then on the page).
  - Now the list stays exactly where it was through the switch, and on Programs and Settings. An
    athlete opened from somewhere else (the athlete list, the day page's switcher, a bookmark) has
    its row brought into view by the least scroll.
- **How:** the tab remembers one more number beside the athletes it already remembers for the
  side list: how far the list was scrolled. Each new list is put back there before it is drawn,
  then the open athlete's row is scrolled into view if it is not. Only the list scrolls, never the
  page; below laptop width there is no side list and nothing changes. Signing out forgets it.
- **Tests:** unit tests for the kept offset (on the page and on the loading screen), a marked row
  outside it, Programs and Settings, a row taller than the list, no list below laptop width, sign-out
  forgetting it, and a list scrolled before the page finished loading being left alone; each fails
  with its guard removed. In the browser, a short laptop window makes the seed's athletes overflow
  the list: a switch from a scrolled list keeps it where it was, and opening the last athlete
  directly shows its row. Both fail on `main`.
