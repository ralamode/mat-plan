# A test pins which account line the "No group for this account" screen shows

- That screen names the signed-in account. Where sign-in has no keys, as in the screenshot harness, a
  fixed example address stands in. No test covered the page with keys, so a mistake that showed a real
  person the example would have gone unnoticed.
- The new page test covers both cases: with keys, the real address and never the example, even before
  the address has loaded; without keys, the example. It also checks that Sign out's description
  includes the account line on this screen and leaves it out for a member of a group.
- No product code changed.
