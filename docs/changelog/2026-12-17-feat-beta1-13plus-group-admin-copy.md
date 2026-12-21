# The screens say "group", "admin", "13–17" and "18 or older"

- The screens follow the 2026-12-16 decision that mat-plan is for athletes 13 or older, with
  accounts for adults only. What the screens called a household is now a **group** (setup, the
  no-group screen, Group settings, the builder's and picker's lines); a question about a duplicate
  weigh-in says to **ask the group's admin** instead of "ask a parent"; and the add-athlete choice
  reads **13–17** or **18 or older** under the legend "Athlete's age", instead of Child or Adult.
- The add screen says once, under its heading, that mat-plan is for people 13 and older. The
  permanence line says the age can't change "even if a 13–17 athlete turns 18", so the label's limit is
  stated where the choice is made (UX panel P1-1).
- The landing page's button reads "Sign in"; its lead and the site description name athletes 13
  and up instead of a parent coaching their kids. The home page's links are a landmark named
  "Programs and settings".
- Nothing stored changes: `kind` keeps `kid` and `adult`, and the code and schema keep the word
  `household`. The privacy notice still names "Household settings" until its own follow-up PR.
