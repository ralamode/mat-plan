- **2026-12-30** — **JOIN-1, PR 1: the database can hold an invite to join a group**
  ([plan](../plans/beta1-join.md)). Nobody sees a change: nothing writes or reads an invite until the
  next PRs. Migration `0040` gives an unused invite its own id and records which adult sent it, and
  the database now allows one open invite per group and address. A group's deletion removes its
  invites before its members, since an invite names its sender. A new test holds the live app to
  naming the columns it reads, so it keeps working while a migration adds one.
