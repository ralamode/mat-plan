# Opening another workout's label in the week saves the one being typed

- **Who it affects:** a parent editing a program's week. Typing a label and then tapping another
  workout's label threw away what was typed. It is now saved, and the page says so.
- **A label that can't be saved** (it holds a character that isn't plain text, such as a pasted tab)
  stays open with its message, and the other one doesn't open until it is fixed or cancelled.
- **What does not change:** Save, Cancel and Escape, and what is sent.
- **Tests:** component tests for each case, and the browser test that the tapped workout stays under
  the thumb now also runs with a label typed above it.

Roadmap: none moved.
