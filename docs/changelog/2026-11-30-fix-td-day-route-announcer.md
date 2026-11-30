# Paging days says the day, and focus stays on the arrow at a date bound

**The announcement.** Next's route announcer reads the page's title, which is streamed in after the
page commits, so on a slow render a screen reader heard the athlete's name, or nothing, instead of
the day. The day nav now says the day itself. A small client island, `day-nav-live.tsx`, writes
`dayTitle` ("Tomorrow · Sat, Nov 21") to a polite region 200 ms after a page turn:

- it is silent on arrival;
- it is silent when only "today" rolls over;
- a turn that a newer one replaced is never said.

**The focus fix.** At a date bound the arrow pressed used to become a `disabled` button, and focus
fell to the page body. It is now an `aria-disabled` button that holds focus, kept out of the Tab
order, and the island moves focus to it when the pressed link was replaced by it. Mid-range it
moves nothing, so a Safari tap (which does not focus the link) adds no speech. A repeat press does
nothing. This is the maintainer's pick (2026-11-30), changing #166's `disabled` choice.

**Still owed.** The tech-debt entry stays open until the change is heard on a device (VoiceOver,
TalkBack). Plan: [td-day-route-announcer.md](../plans/td-day-route-announcer.md).
