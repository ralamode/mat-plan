# Setting up a group says when the page is still loading, and no longer says a save failed when it may have worked

- **Who it affects:** an invited adult creating their group on the setup screen.
  - **The page's scripts are slow or never arrive.** Create stayed dimmed and nothing said why. After
    ten seconds a note below it now says the page hasn't finished loading, to wait a little or reload,
    and that reloading clears the name and the tick. Its Reload link works without the scripts.
  - **An answer that never came.** The page said the save had failed, though the group may exist. It
    now says it couldn't confirm the save. Trying again still opens the right group.
- **What does not change:** what is sent, how a retry is answered, and the words when the server
  itself says a save didn't work, unless an earlier answer was lost.
- **Tests:** component tests for both, and browser tests with the page's scripts blocked and late.

Roadmap: none moved.
