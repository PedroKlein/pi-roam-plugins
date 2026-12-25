# Profiles and Workstreams

Places with no folder of their own, for the way you work across many repos.

- **Profile** (`pedroklein.places.profile`): a context such as Work or Quick. Its config reaches every session below
  it.
- **Workstream** (`pedroklein.places.workstream`): a logical grouping of work inside a profile (or another
  workstream), with its own **memory** and the **repos** it works on.

Profiles can hold profiles and workstreams; workstreams can hold workstreams; a profile never lives in a workstream.

## Config folder

Make a place with a config folder (any folder; `~/` works) and it becomes the place's one source of truth:

```text
instructions.md            in the prompt of every session below the place
skills/<name>/SKILL.md     listed for those sessions (name, description, where to read it)
place.json                 Roam items made at the place
```

Config folders stack: a session gets every folder above it, outermost first. A place without a config folder gets a
plain Instructions item instead.

`place.json` makes Roam's own items, which Roam then runs as usual:

```jsonc
{
	"mcp": {
		"jira": { "url": "https://mcp.example.com/jira" },              // sign in from the item, in the app
		"playwright": { "command": "npx", "args": ["@playwright/mcp"] }
	},
	"skills": { "user": true, "project": true },                       // Roam's Skills switches at the place
	"agentsFiles": { "serverGlobal": true, "machineGlobal": true, "workingFolder": true },
	"templates": { "user": true, "project": true }
}
```

It is applied when the place is made and by **Apply place.json** on the Config folder's page. An apply makes what is
new, remakes what changed and removes what went; items made by hand are never touched. No secrets in the file:
servers that need a sign-in get it in the app.

## Workstream memory and repos

- **Memory**: one Markdown text in the prompt of every session in the workstream. Agents rewrite it whole when they
  learn something a later session needs. A nested workstream shows only its own, and names the workstreams around it.
- **Repos**: identities (`host/owner/repo`), resolved by the [`repos` CLI](https://github.com/PedroKlein/tools). The
  Repos page searches local repos and, with `repos search --remote`, your and your orgs' repos on every account `gh`
  is signed in to, and takes a pasted URL; a repo that isn't local is cloned with `repos resolve --clone`. A new
  workstream's sessions start in its first local repo's default-branch worktree.

## Agent tools

One switchable set, under *Agent tools* in a place's Settings (`pedroklein__places__tools__*`):

| Tool | Does |
| --- | --- |
| `search` | Searches every workstream (name, path, repos, memory), also those the session isn't in. Read only |
| `read` | Reads one workstream whole |
| `remember` | Rewrites the session's workstream memory |
| `track` / `untrack` | Adds (cloning if needed) or removes a repo of the session's workstream |

Agents can also make places: `pedroklein__places__profile__make`, `pedroklein__places__workstream__make`.

## Limits

- `repos` (which uses `gh` for GitHub) and the config folder are read on the Pi's own machine (This device).
- The index shows every workstream, Private ones too.
- Roam's stdio MCP servers take no environment variables: wrap the command (`env VAR=… cmd`) when one needs them.
