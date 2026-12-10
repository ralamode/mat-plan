# Opening Household settings shows the page's frame at once

- **Who it affects:** a parent who opens Household settings, from the side list on a tablet or
  computer or from the Home screen on a phone.
  - Before, nothing changed on screen until the settings page arrived: the page they came from
    stayed up, with its own row still marked in the side list, and on a slow connection they could
    tap again. Athletes and Programs already showed a placeholder at the tap.
  - Now Settings does too: the side list marks Settings straight away, and a placeholder the shape
    of the page's header holds its place, so the header does not move when the page lands.
    A screen reader hears "Loading…" if the page takes more than a second, as on the athlete
    pages.
- **Tests:** two browser tests hold the request open and check the placeholder: at 1280px that
  Settings is the one marked row, and at 390px that the page's header lands where the placeholder
  drew it. Both fail without the new file. The source check that every loading file renders the
  app's frame now lists this one too.
- **Debt:** the [tech-debt](../tech-debt.md) entry "A click on Settings in the nav rail shows
  nothing until the page renders" is paid down and deleted.
