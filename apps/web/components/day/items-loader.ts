import { listedItemsSchema } from '@mat-plan/shared';

import type { MovementPickerData } from '@/lib/movements/movement-option';
import { LISTED_ITEMS_PATH } from '@/lib/program-routes';

/**
 * The live page's items for "Add an extra" (BETA1-G1 2w8): `GET /programs/items`, parsed with the
 * schema the route answers by. `null` for the route's 404 (signed out, or no household), which
 * trying again cannot fix; anything else that is not the list rejects.
 */
export async function loadListedItems(signal: AbortSignal): Promise<MovementPickerData | null> {
  const response = await fetch(LISTED_ITEMS_PATH, { cache: 'no-store', signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`items: ${response.status}`);
  return listedItemsSchema.parse(await response.json());
}
