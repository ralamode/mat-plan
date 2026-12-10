# The setup screen's "try again" message always takes focus

- **Who it affects:** a person creating their household whose save did not land.
  - Before, focus moved to the "try again" message on the next animation frame. If that frame came
    before the message was rendered, focus moved nowhere, and a screen reader user was not taken to
    it. The setup screen's retry test failed in CI for this reason.
  - Now focus moves once the message is on screen, every time.
- **Tests:** one test runs the frame callback at once, the worst case, and fails on the old code;
  another pins that a second retry in a row still moves focus (the old code did that too).
