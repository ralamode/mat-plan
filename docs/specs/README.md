# Engineering specs

One spec per piece of work that **several PRs have to agree on** — a milestone, a large feature, or any
change where the PRs share acceptance criteria, a data contract, or an order that cannot move. Written
after the model is settled and before the first plan. The procedure is the
[`write-spec`](../../.claude/skills/write-spec/SKILL.md) skill.

**Not to be confused with [`docs/spec.md`](../spec.md)**, which is the standing architecture and data
model. Same singular/plural split the backlog already uses: [`docs/plan.md`](../plan.md) is the backlog,
[`docs/plans/`](../plans/) holds one plan per PR.

|                               | Scope                        | Answers                                                      |
| ----------------------------- | ---------------------------- | ------------------------------------------------------------ |
| [`decisions/`](../decisions/) | a decision, outliving any PR | why it is this way, and what was rejected                    |
| `specs/`                      | work spanning several PRs    | what is true when it is done, and what the PRs must agree on |
| [`plans/`](../plans/)         | one PR                       | which files change, and how                                  |

## The specs

| Spec                                                                              | Covers                                                                                                                                   |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [`beta-1-g1-first-invited-family`](./beta-1-g1-first-invited-family.md)           | Beta 1 gate 1, the first invited family: the contract, acceptance and chunk order (signed off 2026-11-30)                                |
| [`v1-22-authoring-program-editing`](./v1-22-authoring-program-editing.md)         | Authoring — the program gets a write path (beta-1 §3b, ADR 0005, V1-22 A)                                                                |
| [`cat-3-movement-library`](./cat-3-movement-library.md)                           | The movement library in Beta 0: taxonomy tables, a reviewed catalog, picker filters and fuzzy search, the fresh start (CAT-3)            |
| [`manual-1-what-is-still-done-by-hand`](./manual-1-what-is-still-done-by-hand.md) | _Inventory, not scheduled_ — every process still run by hand, with an owner and a proposal each; discussed first after Beta 1 (MANUAL-1) |
| [`ladder-1-strength-ladder`](./ladder-1-strength-ladder.md)                       | _Proposed, not scheduled_ — feasibility of an adaptive calisthenics ladder (v2; not yet a `write-spec` spec)                             |
| [`beta-1-g2-three-to-five-groups`](./beta-1-g2-three-to-five-groups.md)           | Beta 1 gate 2, three to five invited groups: the contract, acceptance and chunk order (approved 2026-12-23)                              |

A spec that is really about one PR belongs in `plans/`. If you cannot name what the PRs have to agree
on, there is nothing for a spec to hold.
