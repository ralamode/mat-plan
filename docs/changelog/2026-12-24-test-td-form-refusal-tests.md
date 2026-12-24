# Tests for what the athlete forms and group setup say after a refusal

- When the add or rename form comes back refused before the page has finished loading, a short line
  says it was not saved and to check the message on the form. Tests now show that line for every kind
  of message it can point at, on both forms, including a rename refused because someone else changed
  the name first. Before, the rename form was tested only for the same-name warning, and the add form
  only for the Kid or Adult choice.
- If someone edits the name past a same-name warning before the page has loaded, and focus was on a
  button in that warning, focus moves to the name field. Tests now pin that this happens before the
  browser can paint, and only once.
- On group setup, a spoken "couldn't save" or "tick the box" message is cleared when Create is
  refused again and focus lands on the reason. Tests now cover both places that clear it.
- Checked by breaking it: each of the ten conditions and lines was removed or changed in turn, and
  one test failed each time. No product code changed.
