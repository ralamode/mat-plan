# Settings' Help link opens the privacy notice at "Asking for anything"

- **Who it affects:** anyone in a household who follows the Help line on household settings, and
  invited testers reading the beta guide.
  - Before, the link opened the top of the privacy notice, a long page, and the line told the
    reader to scroll to "Asking for anything, just after Deleting your data".
  - Now every section heading of the notice has a link target named from its words, the same one
    GitHub gives the source file (`#asking-for-anything`). The Help link opens the notice at that
    section and its line reads "…in the privacy notice, under "Asking for anything"." It is a plain
    link, so the browser starts keyboard and screen-reader navigation at the section; the app's
    in-page navigation would scroll there but leave focus at the top. The tester guide links to the
    same section of the notice's source file.
  - A unit test fails if a section's link target goes missing or two headings share one; an e2e
    case follows the Help link at phone width and checks the section is on screen and that Tab
    starts after it.
  - Not in this change: link targets for the notice's sub-headings, a contents list, or any change
    to the notice's text.
