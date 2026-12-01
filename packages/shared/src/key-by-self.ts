/**
 * Keyed lookup for an `as const` value list, derived from the list itself so the
 * literals live in exactly one place. Lets app code compare/branch on a NAMED
 * member (`ENTRY_KIND.bodyweight`) instead of a bare string (constants convention).
 *
 * Its own module, and zod-free, so the zod-free modules behind `@mat-plan/shared/values`
 * (`./values.ts`) can use it. `./enums` re-exports it, so the barrel's `keyBySelf` is this one.
 */
export function keyBySelf<const T extends readonly string[]>(
  values: T,
): { readonly [K in T[number]]: K } {
  return Object.fromEntries(values.map((v) => [v, v])) as { readonly [K in T[number]]: K };
}
