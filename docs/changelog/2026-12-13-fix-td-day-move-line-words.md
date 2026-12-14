# The day page's line after a move says "is back today", not "is back on today"

- **Who it affects:** a parent or athlete who moves a workout from the day page, or taps its Move
  back.
  - Before, the line put "on" before every day, including the words "today" and "tomorrow": "is
    back on today", "is already on tomorrow", "isn't due on today any more, so it stays on
    tomorrow", "has been started, so it stays on today".
  - Now it reads as the program page's lines have since #1063: "on" before a date only ("is back
    today", "is back on Thu, Dec 17"), and "set for" a day a workout keeps ("is already set for
    today. Nothing changed.", "so it stays set for tomorrow"). A workout started on a past day
    "stays on Sat, Dec 12", since "set for" a past day would read as a booking.
- **Code:** `DAY_COPY.moveLine`'s sentences take the ISO days and `today` and say the days
  themselves, so no caller can hand one the wrong form. The "on" form reuses `onDayText`.
- **Proofs:** `move-back-line.test.tsx` pins the sentences' words across today, tomorrow, a date
  and a past day; the existing tests compared the copy with itself.
- **Not changed:** the card's "Started today, so it stays on today." is the accepted prototype's
  wording; the Tech-Debt (Beta 1) row "The day card's 'Started today, so it stays on today.' keeps
  the prototype's 'on today', which the move lines and the program page no longer say" asks whether
  to follow #1063 there too.
