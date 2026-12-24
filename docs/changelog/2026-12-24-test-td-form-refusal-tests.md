# Tests for what the athlete forms and group setup say after a refusal

- When the add or rename form comes back refused before the page has finished loading, a short line
  says it was not saved and to check the message on the form. Tests now show the line staying up for
  every kind of message it can point at, including a rename refused because someone else changed the
  name first. Before, only the same-name warning (and, on the add form, the Kid or Adult choice) was
  covered.
- If someone edits the name past a same-name warning before the page has loaded, focus moves from the
  warning to the name field. Tests now pin that this happens before the browser can paint, and only
  once.
- On group setup, a spoken "couldn't save" or "tick the box" message is cleared when Create is
  refused for another reason. Tests now cover both places that clear it.
- Checked by breaking it: each of the nine lines was removed or changed in turn, and one test failed
  each time. No product code changed.
