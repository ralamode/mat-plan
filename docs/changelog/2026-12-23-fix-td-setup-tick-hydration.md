# Setting up a group keeps a tick and a name made while the page loads, and reads out why Create refused

- **Who it affects:** an adult setting up their group on the setup screen.
  - Before, on a slow phone, a tick on the 13+ statement made while the page was still loading
    showed as ticked but did not count: Create refused it and the box unticked itself. A group name
    typed in that moment was replaced by the default name at Create, and the group was made with
    the default name, which cannot be changed in the app.
  - Now both are kept. The box also tells the browser not to restore it, so going Back to the page
    never brings back a tick the person did not make there.
  - Before, Create without the tick moved focus to the box before its error was on the page, so a
    screen reader could read only the hint. Now the error is in place first and is read before the
    hint. When the box already has focus (a phone does not move focus to a tapped button), the error
    is spoken through the form's status line instead, and again on each Create.
- **Tests:** the setup screen's hydration case types and ticks before hydration; the refusal cases
  check what describes the box at the moment focus arrives and what is spoken when focus is already
  there. Each fails on the old code.
