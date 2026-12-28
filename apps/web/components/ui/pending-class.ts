/**
 * A pending button: `aria-disabled` (a disabled one drops focus to <body>). `Button` now dims it the
 * same way itself, so a new `Button` needs no class. Never on a `destructive` one, which goes grey
 * instead: this would fade its label under 4.5:1.
 *
 * A plain module, not `sheet-form-footer.tsx`: that file is `'use client'`, and a constant read
 * from it in a Server Component is a client reference, not the string.
 */
export const PENDING_CLASS = 'aria-disabled:opacity-60';
