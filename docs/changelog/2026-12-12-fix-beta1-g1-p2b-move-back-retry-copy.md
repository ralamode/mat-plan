# A move's confirmations on the program page say whose workout, which day, and in plain English

- **Who it affects:** a parent who moves a workout from a program page, then uses Move back (or
  Move to, after moving it home). Not live yet: Move a day is wired on the design preview only
  until the move writer ships.
- **Why:** four of these lines could mislead. The "try again" alert said only "Couldn’t move it
  back", although the button stays while the parent scrolls and two siblings can share a workout.
  After a move home, the button said "Move to Wed" beside a line that said "tomorrow". Lines with a
  near day read "isn’t due on today" or "stays on tomorrow". And a Move back that another device had
  already done said "back on today, not today".
- **What changed:**
  - The "try again" alert names the athlete, the workout and the day: "Couldn’t move Athlete One’s Heavy B
    back to today." After a move home it says "to", like its button. Held behind a dialog, it says
    in one sentence where the button is.
  - After a move home, the button uses the line's own word: "Move to today", "Move to tomorrow", or
    the weekday (the date, on today's weekday, so next Tuesday never reads as today). Its
    screen-reader name now starts with those visible words.
  - "on" comes only before a date: "isn’t due today", "is back today", "is back on Tue, Nov 17". A
    workout that stays where it is "stays set for tomorrow".
  - A Move back that was already done elsewhere says "Athlete One’s Heavy B is already back today. It was
    moved back somewhere else."
