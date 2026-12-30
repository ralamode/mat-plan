'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  FOOTER_COPY,
  opensInNewTab,
  PAGE_GUTTER_CLASS,
  PAGE_MEASURE_CLASS,
  PRIVACY_PATH,
  QUIET_LINK_CLASS,
  SHELL_CELL_CLASS,
} from '@/lib/constants';
import { cn } from '@/lib/utils';

/**
 * PRIV-2 — the app's one `<footer>`, so the privacy notice is reachable from every screen rather
 * than only by typing the URL, and so a family inside the app can find it too.
 *
 * ⚠️ **It left the root layout at `UI-5`** and is now rendered by five callers: `AppShell` (every
 * app screen), `app/page.tsx`, `app/privacy/page.tsx`, `app/error.tsx` and `app/not-found.tsx` (UI-6). PRIV-2 chose the layout
 * explicitly to avoid "three use sites that drift" — that paragraph is marked superseded in its own
 * plan, with the reason: a layout cannot read the pathname, so once `/sign-in` needed the footer
 * absent, "one definition" meant a client component on every route or two `contentinfo` landmarks
 * on that screen. The drift PRIV-2 feared is guarded instead by `e2e/a11y.spec.ts`, which asserts
 * the `contentinfo` count per route.
 *
 * Two items (one on household setup, below), because `/privacy` is the SECOND room a stranger can
 * walk into: someone arriving from a consent screen with no idea what this app is needs a way to the landing. ⚠️ The precedent cited
 * here was the gate page's own way-back link (`GATE_COPY.back` — "the one room a stranger can walk
 * into needs an exit"), which `1d` deletes; the rule outlives it, and the sign-in screen now applies
 * it directly by carrying its own mark and privacy link while this footer hides itself there.
 *
 * A `<ul>` and **no `<nav>`**: one `contentinfo` landmark is enough, and a second
 * unlabeled landmark is what axe's `landmark-unique` complains about. Preflight's `list-style: none`
 * is CORRECT here — this is a chrome link row, not prose. (That it must be undone for the notice's
 * lists and kept for this one is why `notice-article.tsx` sets classes per block.)
 *
 * 🔴 **A CLIENT component, and it had to become one — `AUTH-1` 1d, found by a failing e2e test.**
 * It was a server component reading `x-pathname`, a header the proxy forwarded, with a docblock
 * arguing that `usePathname()` would mean "a client component on every route for one attribute".
 * ⚠️ **That argument was wrong about the cost and silent about a bug.** This is ONE leaf in the root
 * layout with no data dependencies — making it client re-renders nothing else — and **Next does not
 * re-render the root layout on a client-side navigation**, so the forwarded header is STALE after a
 * soft nav. `aria-current` was quietly wrong that way all along (the old comment considered a
 * SPOOFED header, never a stale one). `1d` made the staleness load-bearing by hanging the footer's
 * VISIBILITY on it: clicking the landing's sign-in link left the footer rendered on `/sign-in`, so
 * that screen showed two links to `/` and two to `/privacy` — exactly what the suppression exists to
 * prevent. It only passed before because every test reached `/sign-in` by `page.goto` (a hard
 * navigation, which does re-render the layout).
 * ⚠️ `x-pathname` had no other consumer, so `1d` deleted `proxy.ts`'s forwarding and its pins in the
 * same change rather than leaving them behind.
 *
 * 360px, with the arithmetic rather than a trust in flex-wrap: `px-4` leaves a 328px content box;
 * `mat-plan` (~62px at 14px) + `gap-x-4` (16px) + `Privacy notice` (~95px) ≈ 173px, one line with
 * room to spare. `flex-wrap` + `gap-y-1` is for 200% zoom (≈164px effective), where the row stacks
 * instead of overflowing. `min-h-11` on each link is the gate's pattern, and the footer sits OUTSIDE
 * `<main>`, so the a11y spec's `expectLinkTapTargets` counts are untouched.
 *
 * `leavingLosesTyping`: for a page where leaving loses what was typed (household setup), nothing
 * here leaves the page. The home link is dropped _(maintainer, 2026-12-29)_: `/` is the public
 * landing for every caller, signed in or not, and coming back to setup showed the default group
 * name and an unticked 13+ box. The notice opens in a new tab and says so; at ~233px it fits one
 * line at 360px. The footer stays for that one link, though setup's own text links the notice too,
 * so every app screen keeps its `contentinfo`.
 */
export function SiteFooter({
  inShell = false,
  leavingLosesTyping = false,
}: { inShell?: boolean; leavingLosesTyping?: boolean } = {}) {
  const pathname = usePathname();
  // ✅ **The `/sign-in` suppression is GONE at `UI-5`, and `usePathname()` is still here.** The
  // suppression existed because the ROOT LAYOUT rendered this footer on every route, including the
  // one screen that already carries both of its destinations (the mark above the card, a `/privacy`
  // link below it). `UI-5` moves the footer out of the layout: `AppShell` renders it on the
  // authenticated screens and `/` and `/privacy` render it themselves, so `/sign-in` simply never
  // mounts it. A `return null` for a tree it is no longer in would be a branch no render can reach —
  // `e2e/a11y.spec.ts`'s 1280px block asserts the zero `contentinfo` count structurally instead.
  //
  // ⚠️ The hook stays, for `aria-current` below. The structural fix removed a condition, not the
  // reason this is a client component: a server-rendered pathname is stale after a soft nav, which
  // is the bug `1d` found here.

  const items = leavingLosesTyping
    ? [
        {
          href: PRIVACY_PATH,
          label: opensInNewTab(FOOTER_COPY.privacy),
          target: '_blank',
          rel: 'noopener',
        },
      ]
    : [
        { href: '/', label: FOOTER_COPY.home },
        { href: PRIVACY_PATH, label: FOOTER_COPY.privacy },
      ];

  return (
    <footer
      className={cn(
        // The page's gutter (R10), so the footer lines up with the content above it at every width.
        `mx-auto w-full ${PAGE_MEASURE_CLASS} ${PAGE_GUTTER_CLASS} pt-8 pb-6`,
        // At `lg` inside the shell the footer is the grid's second cell, so it takes the cell's
        // width and alignment; below `lg` — and on every page without a rail — it keeps the same
        // centred `max-w-2xl` column it has always had, which is what keeps it under the content
        // rather than under the middle of the window.
        inShell && SHELL_CELL_CLASS,
      )}
    >
      {/* Left-aligned on phones, centred from `sm` up _(maintainer, 2026-11-05)_. The footer's own
          column is `max-w-2xl`, so left-aligned links sit at the left edge of a centred 672px box —
          which on a wide screen reads as "off-centre" rather than "left-aligned", especially under a
          centred card. On a phone the box IS the viewport, so left is simply left, and it keeps the
          links on the thumb side with the rest of the app's text. */}
      <ul className="flex flex-wrap justify-start gap-x-4 gap-y-1 sm:justify-center">
        {items.map(({ label, ...item }) => (
          <li key={item.href}>
            <Link
              {...item}
              // Spelled out after the spread: `pages-need-a-session.test.ts` reads links by their `href=`.
              href={item.href}
              className={QUIET_LINK_CLASS}
              // `usePathname()`, so this is correct after a client-side navigation too — which the
              // forwarded header was not. See the docblock.
              aria-current={pathname === item.href ? 'page' : undefined}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </footer>
  );
}
