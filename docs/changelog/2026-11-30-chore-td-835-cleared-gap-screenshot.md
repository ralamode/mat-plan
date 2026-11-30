# A screenshot state for the editor after Clear, before the new form arrives

`screenshot:ephemeral --state practice-clear-gap` captures the Life row in the gap #835 fixed: the
practice is cleared on the server, and the refreshed page is still on its way. It logs a practice if
none is there, clears it with the download throttled through CDP (1000 B/s), and shoots once
"Cleared" shows. Used for #835's post-merge baseline.
