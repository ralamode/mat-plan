# The starter screen's "You already have a copy" test no longer fails on a busy CI runner

- After a copy that already existed, the screen swaps its button for "Open your copy" and moves focus
  to it a moment later, once the new link is on screen. The test checked focus as soon as the "You
  already have a copy" line appeared, and on a loaded runner React can pause between showing the line
  and moving focus, so the check sometimes found focus still on the page itself.
- The test now waits for focus to arrive, with the same assertion. It still fails if focus never
  moves.
- No product code changed.
