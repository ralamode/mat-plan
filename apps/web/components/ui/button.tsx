import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';

import { ON_TINT_BUTTON_FOCUS_CLASS } from '@/lib/constants';
import { cn } from '@/lib/utils';

/**
 * DELIBERATE DIVERGENCE FROM UPSTREAM shadcn — do NOT let a component regeneration revert this.
 *
 * `min-h-11` (44px) lives in the BASE, not in a size variant (V1-12). AGENTS.md makes ≥44px tap targets a
 * rule, not a preference: the kids log on a phone on the gym floor. Putting it in the base makes every
 * button compliant **structurally** — `min-height` beats the `h-7`/`h-8`/`h-9` the `size` variants set, and
 * `min-h-*`/`h-*` are different tailwind-merge groups so a caller can still override deliberately.
 *
 * The rejected alternative was an opt-in `size="touch"` variant. Opt-in is exactly the failure mode this
 * closes: before V1-12 the rule was spelled out 18 times across call sites (`h-11 text-base` ×6,
 * `min-h-11` ×12) and three buttons had simply been forgotten. `size` now owns padding/text/gap only.
 *
 * **`aria-disabled` looks inactive here too**, so no caller has to remember it: 60% opacity, no press
 * nudge, and no hover fill. It keeps focus, so its ring is `foreground` (the grey ring at 60% is under
 * 3:1). `destructive` goes grey instead, because its label at 60% is about 3:1; forced colours drop
 * that grey, so it takes the system's GrayText there. The hover resets are separate classes: a
 * `hover:not-aria-disabled:` form would stop a caller's own `hover:` from replacing the variant's.
 * Contrast is pinned in `app/inactive-button-tokens.test.ts`; axe skips `aria-disabled` elements.
 */
const buttonVariants = cva(
  "group/button inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring active:not-aria-[haspopup]:not-aria-disabled:translate-y-px aria-disabled:opacity-60 aria-disabled:focus-visible:ring-foreground disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground hover:bg-primary/80 aria-disabled:hover:bg-primary',
        outline:
          'border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 aria-disabled:hover:bg-background dark:aria-disabled:hover:bg-input/30',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-disabled:hover:bg-secondary aria-expanded:bg-secondary aria-expanded:text-secondary-foreground',
        ghost:
          'hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50 aria-disabled:hover:bg-transparent dark:aria-disabled:hover:bg-transparent',
        // Solid (V1-9b B2-prep): the one button that commits a removal, e.g. Clear this day. The label
        // is `destructive-foreground` (4.76:1 light, 6.19:1 dark, pinned in destructive-tokens.test.ts).
        // Hover mixes toward `foreground`, which RAISES the label's contrast in both themes (a `/90`
        // fill would lower it to 4.52:1). Focus is the ✓'s offset outline: inside the dark fill
        // `foreground` is under 3:1.
        destructive: `bg-destructive text-destructive-foreground hover:bg-[color-mix(in_oklch,var(--destructive),var(--foreground)_10%)] aria-disabled:border-border aria-disabled:bg-muted aria-disabled:text-muted-foreground aria-disabled:opacity-100 aria-disabled:hover:bg-muted forced-colors:aria-disabled:border-[GrayText] forced-colors:aria-disabled:text-[GrayText] ${ON_TINT_BUTTON_FOCUS_CLASS}`,
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default:
          'h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: 'h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        icon: 'size-8 min-w-11',
        'icon-xs':
          "size-6 min-w-11 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        'icon-sm':
          'size-7 min-w-11 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg',
        'icon-lg': 'size-9 min-w-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
