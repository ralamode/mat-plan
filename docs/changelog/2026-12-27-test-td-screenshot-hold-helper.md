- **2026-12-27** — **The screenshot script holds a page load with the browser tests' shared helper.**
  Its two captures of the loading screen (after choosing another athlete in the switcher and in the
  side rail) kept their own copies of that step; they now use the helper, and wait until the page
  load is actually held before they capture.
  Tooling only; nothing in the app changes. Roadmap: none moved.
