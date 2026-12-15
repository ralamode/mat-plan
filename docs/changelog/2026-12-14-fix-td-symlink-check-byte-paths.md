# The check for committed symbolic links names every one, even two whose names differ only by an unreadable byte

- **Who it affects:** people working on the code. Nothing changes in the app.
  - Before, `.github/scripts/check-no-symlinks.mjs` read git's list of tracked paths as text. A path
    holding a byte that is not valid UTF-8 decodes to the replacement character, so two links whose
    paths differed only by such a byte read the same and the failure named one of them. The check
    still failed; it just under-reported what to remove.
  - Now it reads the listing as bytes and de-duplicates the links by their bytes. A path that is not
    valid UTF-8 is printed with each byte outside printable ASCII as `\xNN` and marked `(not valid UTF-8)`, so the two
    print differently. Its self-test gains the case (two links held only in the index, since APFS
    refuses such a name on disk).
