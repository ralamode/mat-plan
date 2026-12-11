/**
 * **A full page load to `path`, replacing this history entry** (lane O's setup screen, after
 * `not_found`). Its own module so a component test can `vi.mock` it: jsdom will not let a test
 * replace `window.location`. A soft navigation keeps the client tree, and with it any id a screen
 * holds in a ref; a full load makes the server render the page afresh.
 */
export function fullLoad(path: string): void {
  window.location.replace(path);
}
