# A copy's fields can't be changed while it is being sent

- In "Copy to…", a change made to the name, the days or the label in the moment after tapping Copy was
  lost without a word. Those fields now hold still until the answer comes, as To already did, and
  Cancel still works. If the connection drops, trying again sends the same copy.
- A test now covers a copy that was cancelled: its late answer is ignored by the next copy.
