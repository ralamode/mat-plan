# The Christmas lights' and snow's code is deleted after the season

- **Who it affects:** nobody using the app. The lights already switched themselves off at midnight
  Eastern at the end of December 27, and the snow with them; this deletes the code that drew both.
- **What changed:** `apps/web/components/seasonal/` and `apps/web/public/seasonal/` are deleted, and
  the app shell loses its import and its one line. The tech-debt entry that tracked this is closed.
- **Check after deploy:** a cold signed-in page requests no `/seasonal/` file and draws no strip.
- **Roadmap:** nothing moves.
