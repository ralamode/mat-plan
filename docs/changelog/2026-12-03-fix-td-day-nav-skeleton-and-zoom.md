# The day nav fits at 200% text, and a link to another day no longer jumps as it loads

**A dated link loads without a jump.** Opening a link to a day other than today (a reload, a
shared or bookmarked link, an arrival from another athlete) showed a loading skeleton in today's
shape. The page then landed 52px taller, because off today the day nav has a Today row. The
skeleton now reserves that row when the URL has exactly one `d`, read the way the page reads it.
It cannot know today, so a stale `?d=` that turns out to be today lands 52px shorter. The app's own
links never produce one. The skeleton's bar lives in `nav-rail-memory.tsx` next to
`RememberedSwitcher`: as a sibling file it cost 13.6 KiB of client JS on three routes, and here it
costs 848 B.

**The arrows stay on screen at 200% text.** With the root font size doubled, the ‹ and › boxes
doubled to 88px wide. The date could not shrink under its longest word, so › ended past the edge
of a 360px screen. Now the arrows' minimum width and the row's gap are in px (44 and 8; nothing
changes at normal size), and their height stays rem. The date gets 192px at 360 and 152px at 320.
The arrows sit at the top of the row, so a date that wraps to more lines on today does not move
them. What is below them still does at 200%: today's long date is about four lines, so the strip
sits lower on today than on other days.

`e2e/day-navigation.spec.ts` holds a navigation into `?d=` and compares the skeleton with the
landed nav. It also checks both arrows at 200% text at 360 and 320px, today against yesterday.
Both were seen failing on the previous code. L14's owed WebKit check passes on Playwright's WebKit
(macOS, touch emulated): after a tap on Today, today's cell has focus and no focus ring. The
iPhone device check is still owed.
