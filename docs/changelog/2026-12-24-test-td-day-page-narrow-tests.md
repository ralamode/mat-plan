# The day page's workout band is measured on the narrowest phone width

- The browser tests now check a workout on the day page at 320px wide, where the page's side margin
  narrows: it still reaches both edges of the screen, and its heading lines up with the page.
- The 320px width and the 200% text setting were set up separately in two test files. Both now use one
  shared helper, which also checks that the setting took effect.
- A test that finds a page scrolling sideways no longer says "at 360px" when it ran at another width.
