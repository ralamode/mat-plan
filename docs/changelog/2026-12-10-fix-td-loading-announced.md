# A screen reader says "Loading…" when an athlete's page is slow to open

- **Who it affects:** a person using a screen reader who opens an athlete, the athlete list or the
  add-athlete screen on a slow connection.
  - Before, the loading screen's "Loading…" was never read, so a slow open was silence until the
    page arrived.
  - Now, if the page has not arrived after a second, the screen reader says "Loading…" once. A page
    that arrives sooner says nothing extra, and a full page load stays silent, as the screen reader
    reads the new page itself.
  - Still missing: nothing says the page has arrived when its title does not change, as between two
    athletes on the same day. On a phone, the fix is focus returning to the chosen athlete after a
    switch, already on the tech-debt list.
- **How:** one live region in the root layout, outside every loading boundary, so a change to its
  text is what is read. Each loading screen still carries its hidden "Loading…" for a reader moving
  through it.
- **Tests:** the region renders empty on the server; a fast load and a full page load are never
  announced; a slow one is, and the region empties when the page arrives, so the next slow load is
  announced again; and each of the three loading screens reaches the region. In the browser, a held
  navigation to an athlete's day hears "Loading…" from the root layout's region, which empties when
  the page lands. With the region taken out of the layout, that test fails.
