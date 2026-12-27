# The coverage measurement no longer fails on three slow source scans

- Three tests read every source file to prove that a name appears nowhere it should not: the adult's
  13+ statement columns, `households.synthetic`, and any name for an age or a birthdate. Each parsed
  every file inside one test. Under coverage that took about 5 seconds, vitest's limit, so the
  post-merge Metrics run was often red and recorded no number.
- Each scan now looks at the raw text first and parses only a file that could hold the name. A file
  with a backslash is always parsed by the age scan, since an escape can spell a letter.
- The scans cover the same files and match the same names, and no timeout changed. A planted name
  still turns each one red, and the age scan gains four controls, three of them for escaped spellings.
