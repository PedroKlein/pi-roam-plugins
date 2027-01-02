# Changelog

## Unreleased

- Agents don't find a workstream inside a Private project any more, nor its memory. Only Private profiles and workstreams
  hid what is in them.
- An export leaves out the places you can't see, and puts one that was moved where it is now. It wrote Private ones with
  their memory too.
- When `instructions.md` changes, a session's prompt updates only the Instructions item. It applied the whole `place.json`
  again, with the rights of the server, so an agent that can write that file could change what agents may do.
- **What sessions get** also shows the instructions of a place without a config folder. It said None.
- A workstream that was moved follows the model of the place it is in now, not of the one it came from.
- Agents read all there is about the tools of this plugin. Roam cut it, so how to reference a workstream or a page was
  missing. Prompts are shorter.
- **Add** asks this machine for its repos once, not with every letter you type, and the references of a profile no longer
  ask it with every prompt.
- With the [Send work](../send-work/README.md) plugin, work goes to the workstream or profile whose memory, instructions and
  repos fit it (`PlaceNotes`). Nothing changes without that plugin.
- An Admin can let Participants start sessions from a workstream's page, always in the sandbox of its Session defaults and
  never on This device ([how](README.md#let-participants-start-sessions)). Off by default. The index goes to version 6.
- Other plugins can offer repos in **Add**, each in a group with the plugin's name, and learn on the server which repos a
  session's workstream has ([how](README.md#offer-repos-from-your-plugin)). An Editor without This device can add these.
- Adding and removing repos need Editor, also by calling the server directly; a Participant could do both there. Agents
  without This device can't change the list any more. The Repos kind goes to version 5.
- **Starts in** also offers the workstream's repos that are only on GitHub, cloned when the session starts, and finds
  others to add.
- With the [Sandboxes](../sandboxes/README.md) plugin, **Runs on** below a workstream's message box says whether the
  session runs on This device or in a sandbox. A repo named or picked no longer takes the session out of the sandbox
  that Session defaults ask for, and a new workstream keeps the sandbox of the defaults above it.
- With the [Coordinator](../coordinator/README.md) plugin, a workstream's message box can also go to its coordinator, and
  its threads are listed below the box. Nothing changes without that plugin.
- Config folders, imports, exports, clones and lists of repos need Use on This device, whose files and GitHub accounts
  they reach. On a shared Pi, a session anyone started could use them all.
- A session started from a workstream's page starts in the repo its message names. **Starts in**, below the message box,
  shows which and lets you pick another repo or folder.
- References can be pages: a `url` with a `name` and a reason, in `place.json`, under **Links** on a workstream's page, or
  with the `reference` tool. Prompts name them with their address. A page about one repo names it with `repo`, and shows
  with that repo too. The Repos kind goes to version 4, the index to
  version 5.
- Workstreams connect with one another through their repos' connections, seen from both sides: listed on a workstream's
  page and in its sessions' prompt, and drawn as a map on a profile's page. **Connect** adds one by hand. The index goes
  to version 4.
- The repo map frames the repos of other workstreams with the name of theirs, points its arrows, and names the
  unconnected repos below it instead of drawing them.
- A session's prompt lists the workstreams around its own, with their repos: those it sits in (with their references and
  connections), those inside it, and other workstreams it references with a reason (`place.json` `workstreams` by
  `place.json` id, or the `reference` tool with a `workstream`). The Repos kind goes to version 3, the index to
  version 3.
- Agents can search and read workstreams again: they are present only in their session, so the index answers them
  every place outside a Private one, and the places their session sits in.

- Several people and agents can edit a workstream's memory at once: each sees the others' text and cursors as they type,
  and an agent's rewrite keeps what others changed meanwhile. There is no Save any more (the Memory kind goes to version
  2; memories written before stay).
- Listing this machine's repos, searching GitHub and cloning need Editor instead of Participant (the Repos kind goes to
  version 2). Participants still remove repos and change connections.
- A profile's and a workstream's page starts with Roam's message box. Memory, repos and what sessions get are on that
  one page instead of tabs; import, export and apply are in its ⋯ menu. A profile lists its workstreams.
- A map of a workstream's repos and their connections.
- The Config folder, Memory and Repos no longer have rows of their own in the sidebar.
- A config folder's `instructions.md` becomes the place's native Instructions item (kept in step with the file), so
  it shows in Settings and reaches the prompt as Roam's own instructions.
- References (repos to read, with a reason) and connections between repos: in `place.json` (a profile's reach
  every session below), on a workstream's page, and as the agent tools `reference`, `unreference`, `connect`
  and `disconnect`.
- A workstream's model follows the model above it unless its `place.json` sets one or it was changed by hand.
- A config folder's skills reach the prompt in Roam's own skills format (`<available_skills>`), read with `>` and `|`
  block descriptions as pi reads them; `disable-model-invocation` is ignored.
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
