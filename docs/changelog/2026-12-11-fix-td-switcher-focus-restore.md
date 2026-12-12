# After a keyboard switch from the day page's athlete row, focus lands on the athlete opened

- **Who it affects:** anyone who uses a keyboard on a phone or tablet: a hardware keyboard, or the
  iPad's Full Keyboard Access.
  - Before, pressing Enter on another athlete in the row of names under the day page's heading
    left focus at the top of the page, so the next Tab started from the skip link again. The side
    menu on a laptop already kept focus through a switch.
  - Now focus stays on the athlete just opened, first in the loading placeholder's row and then on
    the page itself, with the focus ring showing. If that name has wrapped below the bottom of a
    short screen, the page scrolls to show it.
- **Not covered:** a switch made with a touch screen reader (VoiceOver, TalkBack) or with switch
  control in tap mode has not been checked on a device. It may still land with no cue; [tech-debt.md](../tech-debt.md) has the entry.
- **Code:** `components/layout/nav-rail-memory.tsx` (the rail's focus flag now records which of the
  two navs focus was in); tests in `nav-rail-memory.test.tsx` and `e2e/a11y.spec.ts`.
