# No request to the sign-in service after the home page has stopped waiting for it

- When the sign-in service is slow, the home page stops waiting after 5 seconds and shows what it can.
  It could still send that service one more request afterwards, whose answer nobody used. It no longer
  does. What a person sees is the same.
