# Dependency updates no longer wait for the maintainer's approval

- The package manifests, `pnpm-workspace.yaml`, `dependabot.yml`, most of the diagram check's folder and
  the build and test configs left `.github/verifier-paths`. The workflows, guards, hooks, scanner
  configs and the Server Action checker stay.
- A new check, `pnpm gates:check`, holds the parts of a manifest that could switch a check off. The
  scripts CI runs, the workspace names, the pnpm major and the install-script list must match
  `.github/scripts/gate-commands.json`, which still waits for the maintainer. CI runs it directly
  after the checkout.
- Not covered, and accepted: a swapped dependency can still replace the program a command starts.
- Plan: [dx-narrow-verifier-list](../plans/dx-narrow-verifier-list.md).
