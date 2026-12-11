# The weigh-in field no longer cuts off a weight on a phone with large text

- **Who it affects:** anyone logging a weigh-in on a phone with the browser's text at 200%.
  - With the text at 200%, the weight field could be too narrow for its number. At 390px wide the
    field, the unit picker and the ✓ shared one line and the field held about four digits, so even
    `100.5` was cut off; at 320px `500.000`, a weight the form accepts, lost its last digit. The test
    that should have caught it typed `77.9`, at 320px only.
  - Now, with large text, the field keeps room for the widest weight it accepts. On most phones the
    ✓ moves beneath the field; at 320px the field takes its own line and the unit picker and the ✓ sit
    beneath it, side by side. With normal text nothing moves.
  - The browser test types `500.000` (the bound's ceiling with every decimal place) into the field at
    320px and 390px, and into Change's editor at 390px. At 320px Change's editor is held to `500.00`: its field is
    shared with practice, and a three-decimal weight there still loses its last digit. That fix is a
    recorded follow-up for the shared editor.
- **Plan:** [the day page's 3a plan](../plans/beta1-g1-3a-day-page.md), L16 (320px with 200% text)
  and the widest-value rule in L1-7.
