/**
 * The adult's 13+ statement (spec § Delta 10 item 3; plan: `docs/plans/beta1-audience-13-plus-statement.md`,
 * D2). Zod-free, so the setup screen can import the wording through `@mat-plan/shared/values`.
 *
 * Each version is a short id with its exact wording and the date the maintainer approved it. **The
 * wording of a version that has shipped is never edited**: a new wording is a new id
 * (`audience-statement.test.ts` pins `'v1'`'s text).
 *
 * `household_members_audience_statement_version_check` accepts exactly {@link AUDIENCE_STATEMENT_VERSIONS}, and
 * `db:verify` pins the two together (`assertCheckCoversConst`). So a new wording is **two deploys**:
 * first the id joins this list and a migration widens the CHECK, with
 * {@link CURRENT_AUDIENCE_STATEMENT_VERSION} unchanged; once that is applied, the current version moves
 * and the screen shows the new wording. A build that sent a version before production's CHECK
 * allowed it would fail every setup.
 */
export const AUDIENCE_STATEMENT_VERSIONS = ['v1'] as const;
export type AudienceStatementVersion = (typeof AUDIENCE_STATEMENT_VERSIONS)[number];

/** The version the setup and join screens show and send. Always a member of the list above. */
export const CURRENT_AUDIENCE_STATEMENT_VERSION: AudienceStatementVersion = 'v1';

/**
 * Whether `version` is the one the screens show today. A version can be listed and not current (an
 * old page, between the two deploys above), and a membership is only ever written with the current
 * one. Called by the setup writer, its membership insert and the preview's fake, and later by the join
 * writer, so the rule is one function. `current` is a parameter only so its test can prove
 * "listed but not current" while the list has one member; no caller passes it.
 */
export function isCurrentAudienceStatement(
  version: AudienceStatementVersion,
  current: AudienceStatementVersion = CURRENT_AUDIENCE_STATEMENT_VERSION,
): boolean {
  return version === current;
}

/** Each version's wording and the date it was approved (the maintainer's, ISO `YYYY-MM-DD`). */
export const AUDIENCE_STATEMENT_WORDING = {
  v1: {
    text: "I'm 18 or older, and everyone I add will be 13 or older.",
    approved: '2026-12-16',
  },
} as const satisfies Record<AudienceStatementVersion, { text: string; approved: string }>;
