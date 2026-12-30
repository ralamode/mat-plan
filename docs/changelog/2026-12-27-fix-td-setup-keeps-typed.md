# Setting up a group keeps what was typed when the page is still loading, out of date or lost its answer

- **Who it affects:** an invited adult creating their group on the setup screen.
  - **Create tapped before the page is ready.** On a slow phone that tap reloaded the page, put the
    default group name back and cleared the 13+ tick, with no message. Now Create is dimmed until the
    page is ready, so neither a tap nor the keyboard's Enter key can clear the form.
  - **A tab left open while the app was updated.** Create answered "Couldn't save. Try again." every
    time, and no retry could work. Now the message says the page is out of date and that the name and
    the tick won't be kept, with a Reload button. The page never reloads by itself, and never brings
    the tick back.
  - **An answer that never came, then a different name.** If the first Create had worked, the group
    keeps the first name, and nothing said so. Now, while the name in the box is not the one that was
    sent, the message below Create says the group may already exist under the earlier name and keep it.
    A line under the name points to that message. The name stays editable.
- **What does not change:** what is sent, how a retry is answered, the 13+ statement, the privacy
  lines, and that nothing typed is stored in the browser.
- **Tests:** component tests for each case, using Next's own error for an action the server no longer
  knows, and a browser test that taps Create and presses Enter while the page's scripts are blocked.
