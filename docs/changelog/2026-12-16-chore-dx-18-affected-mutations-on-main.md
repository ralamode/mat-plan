# A merge to main runs only the mutation patches it can affect; every patch runs nightly

- _Draft; this entry is completed with the implementation._ The plan:
  [dx-18-affected-mutations-on-main.md](../plans/dx-18-affected-mutations-on-main.md).
- Today every push to `main` runs all 712 mutation patches, about four runner-hours per run. After
  this change a merge that touches nothing a patch or its proof reads runs none, a merge that touches
  only files some patches target runs those, and anything on the full-proof list runs all. One
  scheduled run a night runs every patch.
