# place.json

The settings file of a profile's or workstream's [config folder](../README.md#config-folder). Places makes Roam's own
items from it, which Roam then runs as usual.

```jsonc
{
	"id": "work",                                                      // for import: the same id updates the place
	"kind": "profile",                                                 // or "workstream"
	"name": "Work",
	"repos": ["github.com/o/r"],                                       // a workstream's repos
	"references": [
		{ "repo": "github.com/o/lib", "reason": "its API" },              // a repo to read, not change
		{ "url": "https://tickets.example.com/SHOP", "name": "Tickets", "reason": "what is planned" }, // a page to read
		{ "url": "https://dash.example.com/r", "name": "Dashboard", "repo": "github.com/o/r" } // a page about one repo
	],
	"connections": [{ "from": "github.com/o/r", "kind": "depends-on", "to": "github.com/o/lib", "note": "" }],
	"workstreams": [{ "id": "work.infra", "reason": "where it runs" }], // a workstream's: others to read, by place.json id
	"model": { "model": "heavy-1", "thinking": "medium" },             // Session defaults; optional "provider" name
	"mcp": {
		"jira": { "url": "https://mcp.example.com/jira" },              // sign in from the item, in the app
		"playwright": { "command": "npx", "args": ["@playwright/mcp"] } // runs on This device; optional "folder"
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

Every key is optional. Without an `id`, importing the folder again makes a second place. Without a `kind`, a place with
`repos` becomes a workstream and any other a profile. The page lists a key or value it can't use and applies the rest.

Don't put secrets in the file: it has no key for one, and a server that needs a sign-in gets it in the app. An `mcp`
`command` runs on the machine Pi runs on, so read a folder someone gave you before you import it.

## When it is applied

The model, MCP servers and switches are applied when the place is made, when it is imported again, and by
**Apply place.json again** in the place's **⋯** menu. An apply makes what is new, remakes what changed and removes what
went. Items made by hand stay as they are.

A profile's `references` and `connections` are read from the file each time a session gets its prompt.

A workstream's `repos`, `references`, `connections` and `workstreams` come from the file only when it is imported.
Applying doesn't change them. Importing it again replaces what the page has with what the file says, so put what you
changed on the page in the file first. A workstream in `workstreams` is found by its own `place.json` `id`, wherever it
is in Pi. An `id` that none has is a problem the import tells you about.

The place's Instructions item follows `instructions.md`. When that file has changed, the next prompt applies the whole
folder again, `place.json` too. Edit the file, not the item in Settings: a hand edit is lost the next time the file
changes. The same goes for the other items made from the folder.

## The model

`model` sets the place's Session defaults. `thinking` is `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`,
and `medium` if you leave it out. Name the `provider` when two have the same model.

A workstream without a `model` of its own uses the model above it. If it has Session defaults of its own, an apply at
the place above gives them that model. Once you change a workstream's model by hand it keeps yours, until you set it
back to the one above. A model you change by hand on a profile reaches its workstreams at the next apply.

## Agent tools

`tools` makes one tool switches item per namespace, as Settings' agent tools do: `pi__tools__coding`,
`pi__terminals__tools`, `pi__subagents__tools`, `pi__harness__codemode`, `pi__harness__places`, `pi__control__tools`,
`pi__model_tools__tools`, `pi__agent_to_agent__messages`, `pi__context__tools`, `pi__docs__tools`,
`pi__ports__forwards`, `pi__vcs__tools` and `pedroklein__places__tools`.

A switch is the last part of a tool's name (`bash`), or `manage` for the tools that make the item and change its
switches. Since they change what agents may do, only people at Editor and agents at Admin of the place can apply them.

## Limits

- An MCP server that needs a token header can't be declared here, only one you can sign in to.
- An MCP server that is a command gets no environment variables. Wrap the command (`env VAR=… cmd`) when it needs one.
  Anyone who can read the file reads that value, so don't give a secret this way.
