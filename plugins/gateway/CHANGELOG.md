# Changelog

## Unreleased

- A refused key or sign-in no longer ends the message: the next provider answers. The provider rests for an hour, and the
  page says that its key was refused.
- A used-up credit balance or spending limit counts as a limit, also when the provider answers it with 400.
- When no provider can answer, the error names the providers instead of their ids.
- Adding an alias says which letters a name can have.
- Choosing the settings file, and changes that are written to it, need Use on This device.
- A server's policy file can name the gateway: allow it where other model providers are forbidden, or forbid it alone.
- A settings file: keeps the gateway in a `gateway.json` to commit, written from the page and followed when it changes.
- A limit whose error names its period (a daily or monthly spending limit) rests its provider until the next UTC day
  or month, whatever the provider's Limit resets setting says.

## [0.1.0]

- Model gateway: aliases that run on the first of several model providers able to answer, with failover inside the
  same message, rests shared by every session, pinning, reserve providers and limit resets.
- A page with every alias, who answers it now and the providers it is tried on, and every provider, in order, with why
  it rests. Drag to reorder, pin, rest, and search for a model from there.
- The same actions as tools for agents with Admin on the gateway.
