# Routines in code

For agents that draft [routines](../README.md), and for plugins that add parts to them.

## Draft one

An agent drafts a routine with a tool, and a person turns it on. One agent, a weekday morning, and a check first:

```js
await tools.pedroklein__routines__desk__draft({
	name: "Release check",
	prompt: "See if a main dependency has a new major version. Say what it breaks here.",
	starts: [{ kind: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], at: "08:30" }],
	level: "commands",
	bans: ["git push", "npm publish"],
	check: { command: 'cd "$folder" && npm outdated --parseable', changed: true },
	blanks: [{ key: "folder", label: "Folder with the package.json", value: ".", choices: [], ask: false }],
	tells: { to: "inbox", when: "news" },
	needs: "It asks npm for the newest versions.",
});
```

From a template:

```js
await tools.pedroklein__routines__desk__draft({
	template: "New major versions",
	values: [{ key: "folder", value: "web" }],
});
```

With [several steps](steps.md):

```js
await tools.pedroklein__routines__desk__draft({
	name: "Changelog",
	steps: [
		{ kind: "agent", name: "Write", prompt: "Write the changelog of what was merged since the last tag, as your report." },
		{ kind: "approval", name: "Does it read well?", back: "Write" },
		{ kind: "agent", name: "Keep", prompt: "Put the changelog into CHANGELOG.md and commit it.", level: "commands" },
	],
	starts: [{ kind: "weekly", days: ["fri"], at: "15:00" }],
	level: "commands",
	bans: ["git push"],
});
```

## Add to it from another plugin

A routine is put together from things. What starts it implements `Trigger`, what holds a start back implements
`Condition`, and what it does implements `Work`, all from
[contract.ts](https://github.com/PedroKlein/pi-roam-plugins/tree/main/plugins/routines/contract.ts). A thing of yours
that implements one can sit in any routine beside the schedule and the agent that come with this plugin, and the limits,
the history and the Inbox work for it as well.
[testing/routine-parts](https://github.com/PedroKlein/pi-roam-plugins/tree/main/testing/routine-parts) has a small
`Trigger` and `Work`.

The Routines page makes and edits routines that run an agent, a command or several steps. Those with another plugin's parts
are put together in code.

A plugin can also bring templates, for people and agents alike: contribute them to `RoutineTemplates` from
[contract.server.ts](https://github.com/PedroKlein/pi-roam-plugins/tree/main/plugins/routines/contract.server.ts) in your
server part. Give each a name of its own, since a second one with the same name is left out.
