import { NextResponse } from 'next/server';

import { listedItemsSchema } from '@mat-plan/shared';

import { getItemPickerData } from '@/lib/dal/program/picker';
import { sessionUserOrNull } from '@/lib/dal/session';
import { NO_STORE, notFound } from '@/lib/route-miss';

/**
 * The items "Add an extra" lists (BETA1-G1 2w8; board `lane/feat-extras/split`): the caller's
 * household's own items and the library, the same read and scope as the workout editor's picker
 * (`getItemPickerData`). Loaded on the first tap of Add, so the day page never carries several
 * hundred rows, nor sends them again with each ✓.
 *
 * Built as `how-to/[optionId]/route.ts` is: the session in-process, never inherited from the proxy;
 * one 404 for signed out and for no household (ADR 0006); never cached; the answer built with the
 * `listedItemsSchema`, which drops any key it does not name. It takes no input, so there is no id for a caller to try.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await sessionUserOrNull())) return notFound();
  const items = await getItemPickerData();
  if (!items) return notFound();
  return NextResponse.json(listedItemsSchema.parse(items), { headers: NO_STORE });
}
