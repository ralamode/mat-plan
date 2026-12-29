# The spec says what a repeated Undo or Remove of a weight answers

- A phone that sends the same "put it back" twice gets the same success the second time, even when
  the set was un-ticked and ticked again in between.
- A repeated Remove lists only the sets it still holds. A set a later Remove took is left out.
- Spec only: neither Remove nor its Undo is built yet.
