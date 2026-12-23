# The runbook can set up one invited adult's group by hand, before the setup screen

- A new runbook section, "Set up one group by hand, before the setup screen", puts the existing steps
  in order for one invited adult: admit the address, the adult signs in and sees "No group for this
  account", read their account id from the production dashboard, send them the privacy notice and
  the rule (18 or older, everyone they add 13 or older) and wait for their yes, create the group with the
  `create-household` correction, the adult adds themselves, then remove the now-unused admission and
  unset every variable. Each step names the lines its command prints and what to do next.
- It says what the path does not do: no 13+ statement is recorded, the group is named "Home" with no
  rename, and it makes one new group for one adult. It does not start until the privacy notice and
  the data inventory name a group set up this way.
- "A tester can't get in" now names this section as the one exception to "`create-household` is never
  the fix". The section is retired when the setup screen's tick makes `create-household` refuse.
- No code changed.
