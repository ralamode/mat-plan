# Choosing Kid or Adult while the add page loads no longer sends focus back to Kid

- The add athlete form works before the page has loaded: a refusal comes back as the page itself, and
  once the page loads, focus goes to what is wrong. After "choose a kind", that was always the first
  option, Kid.
- If the parent had already chosen Adult by then, and the browser had not focused the option they
  tapped (Safari on iPhone does not), focus still went to Kid, and a screen reader said it was not
  checked, as if nothing had been chosen. Focus now stays where it is.
- If the name was refused as well and has not been changed since, focus goes to the name field, or the
  short "Not saved" line is spoken if the parent is already somewhere else on the form.
- What is saved does not change. Tested in the component tests, not on a real phone or with a screen
  reader.
