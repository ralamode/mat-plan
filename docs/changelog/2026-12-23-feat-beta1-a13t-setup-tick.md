# The setup screen asks for the 13+ statement, and a group is made only with the tick

- **Who it affects:** an invited adult setting up their group. No route in the app opens
  setup yet, so nobody sets up a group this way today.
- **What changed:** the screen shows "I'm 18 or older, and everyone I add will be 13 or older" beside an
  unticked box. Create without the tick makes nothing and says why. With it, the version ticked and
  the time are stored on the adult's membership of the group.
- **If the wording ever changes:** a page still showing the old wording is refused and reloads to show
  the new one, before anything is written. A retry of a setup that already worked still gets its
  first answer.
- **Not covered:** an adult added by an operator's script has no statement on record. The script that
  creates a group by hand will refuse in a follow-up PR (13+ PR 5b).
- **Privacy:** the notice and the data inventory say what setup now stores. No age or birthday is asked.
- **Roadmap:** nothing moves; this advances Beta 1's 13+ direction.
