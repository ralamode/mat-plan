# The setup screen's first privacy line matches the privacy notice

- **Who it affects:** no one yet. The household setup screen is still on the preview route only;
  this is its wording before anyone sees it.
  - Before, the line said the app keeps "the reasons given for moving a workout", which nothing
    stores and the notice does not list, and that Clerk keeps only "the email you sign in with",
    when the notice says Google gives Clerk the email address, name and profile picture.
  - Now it reads: "The app keeps what your household enters: names, Child or Adult, programs, what
    was logged and weigh-ins. Clerk, which runs sign-in, keeps your email address, name and profile
    picture from your Google account." "Your … from your Google account" is so no one reads the
    picture as a child's photo (UX lens). A new case in `setup-screen.test.tsx` pins the Clerk
    clause and the absent move reasons; it fails on the old wording.
  - Not in this change: the notice's "named Home for now" line, which changes when setup goes live,
    and the beta tester guide's copy of the old line.
