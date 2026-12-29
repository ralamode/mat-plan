/**
 * **The one check of an address an admission is written for** (Beta 1 operator Admit screen plan,
 * `docs/plans/beta1-admit-screen.md` D5). The admit core's plain admit, the admit correction and, from
 * the screen's PR, the screen's zod schema all ask it, so the screen and the command line refuse the
 * same addresses.
 *
 * Both checks take an address already trimmed and lower-cased (`normalizeAdmissionEmail`, in
 * `packages/db`), and neither says why an address fails: a refusal must never echo the address.
 */

/** The longest valid address. `admissions_email_shape_check` allows longer; this check does not. */
export const ADMISSION_EMAIL_MAX_LENGTH = 254;

/**
 * Today's shape, `admissions_email_shape_check`'s own: printable ASCII with an `@`, at most
 * {@link ADMISSION_EMAIL_MAX_LENGTH} characters. What `--remove`, `--recover` and `--fresh` accept,
 * so an address stored before the domain rule below can still be removed or replaced.
 */
export function hasAdmissionEmailShape(email: string): boolean {
  return email.length <= ADMISSION_EMAIL_MAX_LENGTH && /^[!-~]+@[!-~]+$/.test(email);
}

/**
 * The shape, plus a dot between two labels in the domain (after the last `@`), so `ann@gmail` is
 * refused here rather than by Clerk on every retry. What a plain admit, and the screen, accept.
 */
export function isAdmittableEmail(email: string): boolean {
  if (!hasAdmissionEmailShape(email)) return false;
  const domain = email.slice(email.lastIndexOf('@') + 1);
  return /^[^.]+(\.[^.]+)+$/.test(domain);
}
