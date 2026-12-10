# Household setup — the setup screen, on the preview route

The real setup screen replaces its stand-in. It shows on the preview route only; no live page
mounts it until the integration PR. Household settings gains a Help line that points to the
privacy notice's contact address.

- **2026-12-09** — **BETA1-G1 O-6: an invited adult's setup screen (O1) is built, with its privacy
  notice and the household name on one page** ([plan](../plans/beta1-g1-5a-onboarding-and-ops.md) →
  § O-6). The name is prefilled "Home", so one tap is enough, and the next step is the existing Add an
  athlete page.
  - Each result has one next step. A new household goes to Add an athlete, and a member calling
    again goes home, never to Add an athlete, so a second device adds no duplicate athlete. Not
    linked goes home, where the no-household page explains. Not found does a full page load, so
    the server issues a new attempt id and the refused one is never sent again (the lane's O-6
    ruling). A refused name shows its message under the field and focuses it. A write that did not
    land shows "Couldn’t save. Try again.", takes focus and keeps the name and the attempt id.
    One tap sends one request.
  - The privacy lines follow `docs/privacy/notice.md` section by section. A test pins that they
    mention weigh-ins and children and never say that only the household can see.
  - The no-household copy is checked for any wording that says the reader was not invited (RG48),
    because an adult holding only a join invitation sees that screen too.
  - The screen has its own a11y spec (`e2e/onboarding.a11y.spec.ts`), which covers what the preview
    route's own walk cannot: a refused name, a write that did not land, the dark theme and 200%
    text, all at 360px.
  - Household settings gains a **Help** section: questions, feedback or a request about your data go
    to the address in the privacy notice, under "Asking for anything". It links the notice and
    never copies the address, so there is one place to change it (a test pins that).
