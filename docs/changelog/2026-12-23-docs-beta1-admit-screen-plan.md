# The plan for admitting an adult from a page in the app

- **Who it affects:** no one using the app yet; this is a plan, with no code.
- **What it decides:** how the maintainer will invite an adult from a phone instead of a terminal.
  Three PRs, after the first invite and before the beta widens:
  - the invitation rules move to code that both the app and today's command-line tool run;
  - a list of who may open the page. The check that they signed in within the last 10 minutes is
    shared with two other plans and built once, in the join plan's first PR;
  - the page itself.
- **Privacy:** the page never says whether an address already has an account. The address will pass
  through the app's host on its way to the sign-in provider, which today's tool avoids, so the plan
  lists the lines of the privacy notice and data inventory that change with the page.
- **Roadmap:** none moved.
