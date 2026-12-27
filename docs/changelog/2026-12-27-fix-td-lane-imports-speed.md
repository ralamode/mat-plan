- **2026-12-27** — **The check that no lane's file imports another lane's runs as one test per
  lane.** Under coverage the whole tree in one test timed out at the 5 s limit on CI, so main's
  coverage run failed. The time is the compiler parsing about 2.4 MB of lane files (each file once),
  which is several times slower with coverage on. Each lane's walk is now its own test: the largest
  lane holds about half the work, so the margin roughly doubles, and a failure names the lane it is
  in. It catches what it caught before.
  Test-only; no behaviour changes. Roadmap: none moved.
