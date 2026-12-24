# On the add and rename forms, a corrected name clears its error, and choosing Adult no longer ends on Kid

- "Enter a name." now goes as soon as the field holds a name, on both the add athlete and the rename
  form. Before, it stayed until the next submit. Deleting the spaces that were refused does not count
  as a name, and clearing the field to retype does not bring the message back.
- On the add form, if someone taps Add without choosing Kid or Adult and then chooses Adult while the
  answer is on its way, focus goes to Adult, or to the name if that was refused too. Before, it went to
  Kid. Focus that is already on something in the form stays there.
- What is saved, and what is refused, does not change. Tested in the component tests, not on a real
  phone or with a screen reader.
