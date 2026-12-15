# With large text on a phone, the weekday boxes wrap into fewer columns instead of cutting off the day names

- **Who it affects:** anyone picking days with large text on a phone: the week's "+ Add" form,
  Copy to…, and Put on when it asks for days.
  - Before, the seven days always sat in four columns. At 200% text on a 360px phone the grid is
    about 148px wide, so each box was about 31px and "Wed" ran over its border.
  - Now the grid has three columns below 12.5rem and two below 9.25rem (a container query on its
    own width), so a day's box is never narrower than 44px, the room "Wed" and "has it" need. At
    normal text and on wider screens it is four columns, as before. The days, their names, their
    order and what a tap does are unchanged.
  - The program builder's browser a11y check now measures every day name inside its box and the
    column count, in the add form (at 360, 195, 190 and 180px, with "has it" shown), the Copy dialog
    and Put on's days (at 360, 195, 180 and 176px). 190px and 180px give the tightest grid, 148px:
    three boxes of exactly 44px.
