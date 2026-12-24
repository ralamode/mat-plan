/**
 * **Which name a logged item shows** (`MOV-1`; Beta 1 G1b chunk 8): the group's own item shows its
 * current name, so a rename reaches past days; a library movement, or an item another group owns,
 * shows what was logged. One rule for every read that shows a logged item.
 *
 * `ownName` is the item's current name **only when this household owns it**, else `null`: the caller's
 * query decides that, through `movementInHousehold(scope)`. ⚠️ Never pass another household's item
 * name here, or a rename in one group would show in another's past days.
 */
export function shownItemName(ownName: string | null, loggedName: string | null): string | null {
  return ownName ?? loggedName;
}
