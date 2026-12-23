# The two workflows that read pull requests with main's rights stop after 10 minutes

- Every job in `verifiers.yml` and `verifier-label.yml` now has a 10-minute limit; GitHub's default is
  six hours. A job cut off is never a pass, and the limit does not end a run waiting for approval.
- A self-test fails when any other workflow uses their trigger, `pull_request_target`.
- A pull request whose file list reaches GitHub's maximum of 3000 now counts as a verifier change, in
  CI's label and in the local merge hook. The list may be cut there, and a guard file could be missing
  from it.
- SECURITY.md and the workflow comments now say that these runs can read `main`'s Actions cache but not
  write to it, and that the approval environment and the Actions policy are in place.
- Plan: [dx-verifier-policy-followups](../plans/dx-verifier-policy-followups.md).
