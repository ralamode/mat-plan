# Snow falls over every signed-in page through December 27

- **Who it affects:** everyone signed in, on every page with the app's shell, the day page
  included, until the Christmas lights switch off (2026-12-28 00:00 America/New_York).
- **What changed:** small, sparse flakes drift down over the whole page, behind every tap and under
  an open sheet. It is the same seasonal stylesheet as the lights, so there is no new JavaScript, and
  it moves only by `transform`, which the phone's compositor handles without repainting the page.
  It is off for anyone whose device asks for reduced motion, under forced colours and in print.
- **Accessibility, decided:** the snow keeps falling with no stop control. WCAG 2.2.2 (Pause, Stop,
  Hide) asks for one; the maintainer accepted the gap for this family-only, ten-day release and
  ruled out bringing it back this way for more people _(maintainer, 2026-12-17)_.
- **Test:** the stylesheet's test now pins that it styles only the lights and the snow, that only
  the snow animates and only by `transform`, and that reduced motion turns it off.
- **e2e:** four specs waited for every animation on the page to finish before measuring or
  scanning it, and an infinite one never does, so the snow timed them out. They now wait only for
  animations that can finish (`iterations !== Infinity`), the rule the day page guide records.
- **Roadmap:** nothing moves. The lights' removal PR deletes this too.
