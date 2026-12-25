# Changelog

## Unreleased

- References (repos to read, with a reason) and connections between repos: in `place.json` (a profile's reach
  every session below), on a workstream's Repos page, and as the agent tools `reference`, `unreference`, `connect`
  and `disconnect`.
- A workstream's model follows the model above it unless its `place.json` sets one or it was changed by hand.
- Skills with `disable-model-invocation: true` are listed apart, only for when the person asks for them.
- `place.json` `tools`: agent tool switches by tools namespace (`pi__tools__coding`: `{ "bash": false }`;
  `enabled` for code mode and subagents), applied only by people at Editor and agents at Admin of the place.
- Import answers the problems of applying each `place.json`, not only of reading it.
- A config folder outside any repo is kept as `~/…`.

## [0.1.0]

- Profiles and Workstreams: places with no folder, configured from a config folder (`instructions.md`, `skills/`,
  `place.json`: MCP servers and the prompt switches).
- Workstream memory (one Markdown text in every session's prompt), repos (by identity, resolved by `repos`), a picker
  over local repos, your and your orgs' GitHub repos and pasted URLs, and Session defaults starting in the first local
  repo.
- A read-only index of every workstream for the agents, and the agents' tools as one switchable tool set.
