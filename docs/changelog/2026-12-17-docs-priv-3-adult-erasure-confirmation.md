# An adult athlete's erasure is confirmed at their sign-in address, and they are told when an owner asks

- **Who it affects:** adult athletes (18 or older) in a household, the household's owners, and
  everyone who reads the privacy notice. Nothing in the app changes; these are the by-hand
  erasure steps and what the notice says about them.
- **What changed:**
  - An adult asking to erase their own profile confirms at the address their sign-in account uses.
    One with no sign-in account confirms at an address an owner vouches for, on the owner's own
    channel. Their full copy goes only to an address confirmed one of those two ways. This replaces
    "the address they first wrote from".
  - When an owner asks to erase an athlete's profile, every other owner is told the same day,
    whatever the athlete's age, and an athlete 18 or older is told too, at their sign-in address,
    and can object. An adult with no sign-in account cannot be told, so such a request stops and
    goes to the maintainer.
  - For an adult's own request, each owner is told, not "the owner"; none can cancel it.
  - A request that is cancelled, objected to and then withdrawn, or lapses has its email threads
    deleted at once, with its ledger entry.
  - The tester guide's "Leaving" section follows.
- **Test:** the in-app notice is regenerated from `notice.md`.
- **Privacy:** nothing new is stored. The data inventory records this re-read, the athlete
  ledger's new "how it was confirmed" values and the mailbox's shorter keep for a request that never
  reaches the apply. Four tech-debt rows close.
- **Roadmap:** nothing moves; this is a `PRIV-3` follow-up to the 13+ notice.
