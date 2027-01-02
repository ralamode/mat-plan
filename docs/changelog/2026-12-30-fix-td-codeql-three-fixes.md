- **2026-12-30** — **Three findings of the repository's security scan are fixed.** The function that
  drops trailing zeros from a number used a pattern whose running time grew with the square of the
  text's length. It now walks back from the end once and gives the same answers, so no exported file
  changes. The one that tidies the end of a copied workout's name used the same kind of pattern on at
  most 23 characters, so it was never slow; it is rewritten the same way to clear the finding. In the
  bundle-size check, a backslash before a `|` in a route's name could end a cell of its report's table
  early, and the line it asks a person to paste was refused for a route with a `|` in it. Roadmap:
  none moved.
