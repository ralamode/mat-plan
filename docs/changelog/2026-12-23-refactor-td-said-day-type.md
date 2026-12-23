- **2026-12-23** — **The type checker now refuses a day worded the wrong way in a moved workout's lines.**
  `onDaySaid` adds "on" before a date but not before "today" or "tomorrow", and it took any text, so
  a later caller passing "Today" would have read "on Today". It now takes the
  `SaidDay` type `daySaid` returns (`apps/web/lib/date.ts`), and a plain string is refused. No words on any page change.
