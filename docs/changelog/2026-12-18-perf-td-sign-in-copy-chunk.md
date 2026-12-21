# Pages no longer download the sign-in screen's text

- **Who it affects:** anyone opening the app. Each page loads slightly less code; every word on
  screen is unchanged.
- **What changed:** the sign-in screen and the setup screen share one link label, "What this app
  stores". The setup screen runs in the browser and read the label from the object that holds all of
  the sign-in screen's text, in a file every page loads, so every page downloaded that text. The
  label is now its own constant (`PRIVACY_LINK_LABEL` in `apps/web/lib/constants.ts`), which both
  screens use, and nothing that runs in the browser reads the rest.
- **How it is measured:** CI's bundle-size check compares each page's JavaScript with `main`'s.
- **Roadmap:** nothing moves.
