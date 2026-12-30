# No request to the sign-in service after the home page has stopped waiting for it

- The home page waits at most 5 seconds for the sign-in service. If our own server was so slow that it
  had not yet asked by then, it could still ask afterwards, for an answer nobody used. It no longer
  does. What a person sees is the same.
