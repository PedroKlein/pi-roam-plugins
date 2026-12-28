# place.json

The settings file of a [profile's or workstream's](../README.md) config folder.

`place.json` makes Roam's own items, which Roam then runs as usual:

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

A workstream's `workstreams` are found by their `place.json` id when it is imported, once every place of the folder is
in, so one can name a workstream that comes later; an id no other workstream has is a problem of the import.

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
