# An agent session that reads untrusted text holds no secrets in the same context

- `AGENTS.md` gains a short security rule after the pointer to `SECURITY.md`: no agent session
  combines private data, untrusted content and a way to send data out (the "lethal trifecta").
- It names each leg as it appears in this repo, then three rules: untrusted text is read by a
  subagent with no write or network tools that returns a fixed-shape summary; text addressed to an
  agent is a finding, as `review-pr`'s CI mode already treats it; outbound writes stay behind the
  deterministic scans, with an agent tool's auto-approval as a backstop only.
- Nothing in the app or CI changes.
