# The weigh-in field's width test asks Tailwind which classes set padding or a border width

- **Who it affects:** people working on the code. Nothing changes for a person using the app.
- **Why:** the unit test behind the weigh-in field's minimum width fails when the input gains a
  padding or border-width class beside its usual `px-3` and `border`. It recognised those classes
  with a hand-written pattern that missed several Tailwind 4 spellings (the `!` important marker,
  `length:`- and `line-width:`-typed values, `border-[thin]`, `border-[calc(…)]`, arbitrary
  properties such as `[padding-inline:4px]`), so an override written that way would leave the
  minimum wrong with the test still green; and it read a bracketed colour (`border-[#fff]`) as a
  border width.
- **What changed:**
  - The test compiles each of the input's classes with the repo's own Tailwind, variants dropped,
    and counts the ones whose CSS sets a padding or a border-width property. No list of class
    spellings is left to fall behind Tailwind.
  - A new case checks that filter against one class for each way it could go blind: a variant
    left on, a `:` inside brackets, the important marker, typed and arbitrary values, and colour or
    text classes that set neither.
