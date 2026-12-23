# Two safety behaviours of the starter's "Make an editable copy" button now have tests

- If a copy's answer arrives after the person has left the starter screen, the screen does nothing:
  it does not open the copy and leaves no "copied" note for the program page. Nothing tested that,
  so deleting the check kept the suite green. A test now holds the answer back, leaves the screen,
  then lets it land.
- A second tap after a refusal clears the old message while the new attempt is out, so a screen
  reader reads the refusal again if it repeats. A test now checks the message is empty while the
  second attempt is pending, and back once it is refused again.
- Each test fails when the line it covers is deleted. No product code changed.
