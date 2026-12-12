# The weigh-in field's width test recognises every way of writing a padding or border width

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** the unit test behind the weigh-in field's minimum width fails when the input gains a
  padding or border-width class beside its usual `px-3` and `border`. Its filter missed a few
  Tailwind 4 spellings (the `!` important marker at either end, `length:`-typed values such as
  `px-[length:4px]` and `border-(length:--w)`), so an override written that way would leave the
  minimum wrong with the test still green; and it read a bracketed colour (`border-[#fff]`) as a
  border width, so adding one would have failed it for the wrong reason.
- **What changed:**
  - The filter drops variants only at a `:` outside brackets and parentheses, strips a leading or
    trailing `!`, and counts a bracketed or typed value as a border width only when it is a length.
  - A new case lists each spelling, padding, border width and neither, so a narrowed filter fails
    by name.
