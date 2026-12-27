# Five more slow source scans no longer near the coverage run's time limit

- Three scans failed the post-merge coverage run on a slow runner by passing vitest's 5-second limit:
  the uuid-validator scan, the "no equipment is computed" scan, and the check that the import guard
  sees the same exported names as the TypeScript checker. Two more in the same guard were close.
  Parsing TypeScript is nearly all of their time, and it runs about five times slower under coverage.
- The first two now match a file's raw text and parse only a file that could hold a hit. The checker
  loads every first-party file, and a package only where its names could be passed on.
- The import guard's two scans that must parse every file run as four tests each, on shares dealt from
  the full file list. A test asserts that the shares are exactly that list.
- The scans cover the same files and catch the same names, and no timeout changed. Planted hits turn
  each one red, and the controls for the filter, the shares and the checker are in the suite.
