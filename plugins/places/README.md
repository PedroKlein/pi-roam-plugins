# Profiles and Workstreams

Places with no folder of their own, for the way you work across many repos.

- **Profile** (`pedroklein.places.profile`): a context such as Work or Quick. Its config reaches every session below
  it.
- **Workstream** (`pedroklein.places.workstream`): a logical grouping of work inside a profile (or another
  workstream), with its own **memory** and the **repos** it works on.

Profiles can hold profiles and workstreams; workstreams can hold workstreams; a profile never lives in a workstream.

## Config folder

Make a place with a config folder and it becomes the place's one source of truth. A folder is a path (`~/` works) or
`host/owner/repo/…`, a folder inside a repo, found in that repo's local worktree through `repos` (so the same place works
on any machine that has the repo):

```text
instructions.md            kept as the place's native Instructions item (named after the place): appended to
                           the prompt of every session below, after the levels above
skills/<name>/SKILL.md     listed for those sessions (name, description, where to read it); one with
                           `disable-model-invocation: true` is listed apart, for when the person asks for it
place.json                 Roam items made at the place
```

Config folders stack: a session gets every folder above it, outermost first. A place without a config folder gets a
plain Instructions item instead.

`place.json` makes Roam's own items, which Roam then runs as usual:

```jsonc
{
	"id": "work",                                                      // for import: the same id updates the place
	"kind": "profile",                                                 // or "workstream"
	"name": "Work",
	"repos": ["github.com/o/r"],                                       // a workstream's repos
	"references": [{ "repo": "github.com/o/lib", "reason": "its API" }], // repos to read, not change
	"connections": [{ "from": "github.com/o/r", "kind": "depends-on", "to": "github.com/o/lib", "note": "" }],
	"model": { "model": "claude-opus-5.5", "thinking": "medium" },     // Session defaults; optional "provider" name
	"mcp": {
		"jira": { "url": "https://mcp.example.com/jira" },              // sign in from the item, in the app
		"playwright": { "command": "npx", "args": ["@playwright/mcp"] }
	},
	"skills": { "user": true, "project": true },                       // Roam's Skills switches at the place
	"agentsFiles": { "serverGlobal": true, "machineGlobal": true, "workingFolder": true },
	"templates": { "user": true, "project": true },
	"tools": {                                                         // agent tool switches, by tools namespace
		"pi__tools__coding": { "bash": false, "write": false },         // a switch left out stays on
		"pi__harness__codemode": { "enabled": false }                    // code mode and subagents have "enabled"
	}
}
```

`tools` makes one tool switches item per namespace, as Settings' agent tools: `pi__tools__coding`,
`pi__terminals__tools`, `pi__subagents__tools`, `pi__harness__codemode`, `pi__harness__places`,
`pi__control__tools`, `pi__model_tools__tools`, `pi__agent_to_agent__messages`, `pi__context__tools`,
`pi__docs__tools`, `pi__ports__forwards`, `pi__vcs__tools` and `pedroklein__places__tools`. A switch is the last part
of a tool's name (`bash`), or `manage` for the item's own make, config and switch tools. Since they change what agents
may do, only people at Editor and agents at Admin of the place apply them.

It is applied when the place is made and by **Apply place.json again** in the place's **⋯** menu. An apply makes what is
new, remakes what changed and removes what went; items made by hand are never touched. No secrets in the file:
servers that need a sign-in get it in the app.

A `model` sets the place's Session defaults: a profile gets its own, a workstream's own (made with it) gets the model.
A workstream's own Session defaults exist for its first repo's folder; its model follows the model above it unless its
`place.json` sets one or someone changed it by hand (setting it back to the model above makes it follow again). An
apply at a place passes the model down to every workstream below it; a model changed by hand above (not in a
`place.json`) reaches them at the next apply.

The Instructions item follows the file: an apply makes or updates it, and so does the next prompt after the file
changes. Edit the file, not the item in Settings: a hand edit is replaced at the next apply.

## Place view, import and export

Each profile and workstream opens on one page: Roam's message box to start a session there, then what the place holds
and **What sessions get** (instructions, skills and the model, each opening to the places it comes from, top down).

- A workstream shows its **Memory**, edited in place, and its **Repos**, each opening to its connections. **Map** draws
  the repos and how they connect; on a phone there is only the list.
- A profile shows its **Workstreams**, with their repos and sessions counted.

The **⋯** menu applies `place.json` again, imports and exports:

- **Import** reads a folder holding a `place.json` and makes a place from it right below the place you import into,
  and one inside it for every subfolder holding a `place.json`. Each place's config folder is its own folder. A place
  imported before with the same `id` is updated instead (folder, `place.json` applied, a workstream's repos,
  references and connections set to the file's). A
  `memory.md` becomes a workstream's memory when it has none yet.
- **Export** writes a place and the places in it into `<folder>/<name>/`: `place.json` (id, kind, name, a workstream's
  repos, references and connections, and its
  config folder's settings), `instructions.md`, `skills/` and, if asked, `memory.md`. A place without an id gets one.

Both need Editor at Global, and are also agent tools.

## Workstream memory, repos, references and connections

- **Memory**: one Markdown text in the prompt of every session in the workstream. Agents rewrite it whole when they
  learn something a later session needs. A nested workstream shows only its own, and names the workstreams around it.
  **Edit** opens it to type in: several people can at once, each edit kept as it is made, and an agent's rewrite keeps
  what others changed since it read the text.
- **Repos**: identities (`host/owner/repo`), resolved by the [`repos` CLI](https://github.com/PedroKlein/tools). The
  page's **Add** searches local repos and, with `repos search --remote`, your and your orgs' repos on every account `gh`
  is signed in to, and takes a pasted URL; a repo that isn't local is cloned with `repos resolve --clone`. A new
  workstream's sessions start in its first local repo's default-branch worktree. **Add** needs Editor, as it reaches this
  machine and your GitHub accounts; Participants can remove repos and change connections. Agents can do both, so a
  Participant can still ask one.
- **References**: repos the workstream reads but doesn't change (an API, a library, docs), each with a reason; listed
  with their local folders, cloned when an agent adds one. A profile's `place.json` references reach every session
  below it.
- **Connections**: how two repos relate, `from` `kind` `to` (`depends-on`, `deploys-to`, `configures`, `shared-lib`,
  `imports`, `consumes`, `related`), with a note. A profile's `place.json` connections reach every session below it.
  Notes about a repo belong in the memory.

## Agent tools

One switchable set, under *Agent tools* in a place's Settings (`pedroklein__places__tools__*`):

| Tool | Does |
| --- | --- |
| `search` | Searches every workstream (name, path, repos, memory), also those the session isn't in. Read only |
| `read` | Reads one workstream whole |
| `remember` | Rewrites the session's workstream memory |
| `track` / `untrack` | Adds (cloning if needed) or removes a repo of the session's workstream |
| `reference` / `unreference` | Adds (cloning if needed, with a reason) or removes a reference of the session's workstream |
| `connect` / `disconnect` | Adds or removes a connection between repos of the session's workstream |
| `import` / `export` | Makes or updates places from a folder of `place.json` files; writes a place as one |

Agents can also make places: `pedroklein__places__profile__make`, `pedroklein__places__workstream__make`.

## Limits

- `repos` (which uses `gh` for GitHub) and the config folder are read on the Pi's own machine (This device).
- The index answers only places the caller may see, with their current names.
- A model changed by hand on a profile reaches the workstreams below at the next apply, not at once.
- MCP servers that need a token header (not a sign-in) can't be declared yet: `place.json` takes no secrets.
- Roam's stdio MCP servers take no environment variables: wrap the command (`env VAR=… cmd`) when one needs them.
