- **2026-12-24** — **The tech-debt entry for the page title that briefly disappears after a save now
  names the cause** ([entry](../tech-debt.md)). It is a fault in Next.js: each response replaces the
  page's title, and the new one can arrive about 300 ms late. The one setting that avoids it was
  measured and declined, because the day page's loading skeleton would show 92 to 296 ms later on a
  fresh load. The entry says what to check at each Next upgrade. Docs only.
