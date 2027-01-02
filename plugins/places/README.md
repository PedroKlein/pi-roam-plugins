# Profiles and Workstreams

Places with no folder of their own, for the way you work across many repos. A workstream knows its repos, how they
connect, and what was decided last week. Every session you start in it knows that too.

![A workstream: its memory, its repos, and what a session started here gets](images/workstream.webp)

- **Profile** (`pedroklein.places.profile`): a context such as Work or Quick. Its config reaches every session below
  it.
- **Workstream** (`pedroklein.places.workstream`): a logical grouping of work inside a profile (or another
  workstream), with its own **memory** and the **repos** it works on.

Profiles can hold profiles and workstreams; workstreams can hold workstreams; a profile never lives in a workstream.

## When it helps

- **A project that spans repos.** The checkout lives in `storefront`, `orders-api` and `infra`. Start a session on the
  checkout instead of picking one of the three folders.
- **A fix in just one of them.** Name the repo in your message and the session starts there, with that repo's
  `AGENTS.md` and skills.
- **Picking up where another session stopped.** Agents write decisions into the memory and read it at the start, so you
  don't explain them again.
- **Different rules for different work.** Work has its own instructions, skills, MCP servers and model; side projects
  have others.
- **The same setup on every machine.** The config is a folder in a repo. Clone it, import it, and the places are there.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/places`. It needs the [`repos` CLI](https://github.com/PedroKlein/tools) for repos, and `gh` for those on GitHub.

## The place's page

Each profile and workstream opens on one page: a message box to start a session there, then what the place holds
and **What sessions get** (instructions, skills and the model, each opening to the places it comes from, top down).

- A workstream shows its **Memory**, edited in place, and its **Repos**, each opening to its connections. **Map** draws
  the repos and how they connect, those of another workstream in a frame with its name.
- **Links** lists the pages it needs, each opening in a new tab.
- **Connected workstreams** lists the ones it connects with and why, from either side.
- A profile shows its **Workstreams**, with their repos and sessions counted. **Map** draws how all of those below it
  connect.

On a phone there are only the lists.

### Start in the right repo

A session works in one folder and gets that folder's `AGENTS.md` and skills. On a workstream's page, name a repo in the
message ("fix the retry bug in orders-api") and the session starts in it. **Starts in**, below the message box, shows
where before you send. Click it to pick another repo or any folder.

![The message names a repo, and the session will start in it. The menu also has the repos that are only on GitHub](images/start.webp)

- It looks for the repo's name as a whole word. With several, the first one named counts. With none, the session starts
  in the workstream's first repo.
- What you pick stays, whatever you type. **Undo** goes back to the message.
- A repo that is only on GitHub is cloned with `repos` when the session starts, if you pick it. Naming it in the message
  doesn't clone anything. If the clone fails, you get your message back with the reason.
- **Find another repo…** adds one the workstream doesn't have yet, from this machine or from GitHub, and picks it.
- Editors who can't use this machine's repos get Roam's own message box, without this. Roam's start screen doesn't have
  it either.

With the [Sandboxes](../sandboxes/README.md) plugin, **Runs on** next to it says which machine the session gets: This
device, where it works in your own folder, or a sandbox, where it works on a copy.

![Runs on: This device, or one of two sandboxes](images/runs-on.webp)

It begins with the machine of the place's Session defaults and keeps it whichever repo you name or pick. Where This
device is disabled and there is one sandbox, it says so and there is nothing to choose.

![The repos of a workstream and how they connect, one of them in another workstream](images/map.webp)

![The workstreams of a profile and how they connect](images/workstreams.webp)

![The instructions a session gets, and which place each comes from](images/instructions.webp)

![A profile and its workstreams](images/profile.webp)

### Let participants start sessions

Roam lets only Editors start sessions. With the [Sandboxes](../sandboxes/README.md) plugin, an Admin can let Participants
do it too: **Who can start sessions…** in the ⋯ menu of a workstream, or of a profile for every workstream in it. It is
off until then.

![The switch that lets participants start sessions](images/who-starts.webp)

A Participant then gets a message box on the workstream's page. Their session always runs in the sandbox that the place's
Session defaults name, with the model they name, and never on This device. If the message names a repo of the workstream
that is already on This device and the sandbox lists it, the session starts on a copy of it.

![A participant's message box: the sandbox is the only choice](images/participant.webp)

- They stay Participants in their session: they can write, stop it and read its files. Its model, settings and terminal
  stay with Editors. Everyone in the workstream sees it.
- Without a sandbox in Session defaults, or once that sandbox is deleted, nobody but Editors can start one, and the page
  says why.
- Each session costs model use and a container, and there is no limit on how many a Participant starts.
- Participants reach whatever the sandbox does: its variables, its network and the repos it can copy.

### Talk to a coordinator

With the [Coordinator](../coordinator/README.md) plugin, the message box can also go to the workstream's coordinator, one
long chat that hands the work to other sessions.

<img src="./images/phone.webp" alt="A workstream on a phone" width="300">

## Workstream memory, repos, references and connections

- **Memory**: one Markdown text in the prompt of every session in the workstream. Agents rewrite it whole when they
  learn something a later session needs. A nested workstream shows only its own, and names the workstreams around it.
  **Edit** opens it to type in: several people can at once, each edit kept as it is made, and an agent's rewrite keeps
  what others changed since it read the text.
- **Repos**: identities (`host/owner/repo`), resolved by the [`repos` CLI](https://github.com/PedroKlein/tools). The
  page's **Add** searches local repos, those [other plugins offer](#offer-repos-from-your-plugin) and, with
  `repos search --remote`, your and your orgs' repos on every account `gh` is signed in to, and takes a pasted URL. A
  repo from GitHub or a URL is cloned with `repos resolve --clone`; one that another plugin offers is only listed. A new
  workstream's sessions start in its first local repo's default-branch worktree, or in
  [the repo the message names](#start-in-the-right-repo). Adding and removing need Editor; Participants can change
  connections. Agents change repos only where they may use This device: in a sandbox they can't, and ask you to.
- **References**: repos the workstream reads but doesn't change (an API, a library, docs), each with a reason; listed
  with their local folders, cloned when an agent adds one. A profile's `place.json` references reach every session
  below it. For code that a repo depends on, whoever works on it, use the [Repos](../repos/README.md) plugin.
- **Links**: pages the workstream reads (a ticket project, a wiki page, a dashboard), each with a name and a reason;
  written among `place.json`'s `references`, with a `url` instead of a `repo`. Prompts get the name, address and reason,
  not the page, and sessions inside the workstream get them too, so keep to the few pages its work keeps needing. A link
  about one repo says so with `repo`, and also shows with that repo's connections, in the list and beside the map. A link
  gives no access: agents open it with the tools or skills they have there, which the reason can name.
- **Connections**: how two repos relate, `from` `kind` `to` (`depends-on`, `deploys-to`, `configures`, `shared-lib`,
  `imports`, `consumes`, `related`), with a note. A profile's `place.json` connections reach every session below it.
  Notes about a repo belong in the memory.
- **Connected workstreams**: a connection between repos of two workstreams connects the workstreams, whichever of them
  records it. **Connect** adds one by hand, with a reason, for what no repo connection says; it is the same reference as
  `place.json` `workstreams`. Both workstreams show it, and only the one that made it can remove it.
- **Workstreams around**: a session's prompt also lists, with their repos, the workstreams its own sits in (their
  references and connections too, so shared ones are written once, at the outer one), every workstream inside it, and
  the workstreams it references (`place.json` `workstreams`, or the `reference` tool with a `workstream`), each with
  a reason. The other workstreams connected with it are listed with what connects them. Their memory stays theirs:
  agents read it with `read`.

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

`place.json` makes Roam's own items at the place: MCP servers, the model, and switches for skills, `AGENTS.md` files and
agent tools. For a workstream it also names the repos, references and connections. See
[place.json](docs/place-json.md) for every key and when it is applied.

```json
{
	"id": "checkout",
	"kind": "workstream",
	"name": "New checkout",
	"repos": ["github.com/northwind/storefront", "github.com/northwind/orders-api"],
	"model": { "model": "heavy-1", "thinking": "medium" }
}
```

## Import and export

The **⋯** menu applies `place.json` again, imports and exports:

- **Import** reads a folder holding a `place.json` and makes a place from it right below the place you import into,
  and one inside it for every subfolder holding a `place.json`. Each place's config folder is its own folder. A place
  imported before with the same `id` is updated instead (folder, `place.json` applied, a workstream's repos,
  references and connections set to the file's). A
  `memory.md` becomes a workstream's memory when it has none yet.
- **Export** writes a place and the places in it that you can see into `<folder>/<name>/`: `place.json` (id, kind, name, a workstream's
  repos, references and connections, and its
  config folder's settings), `instructions.md`, `skills/` and, if asked, `memory.md`. A place without an id gets one.

Both need Editor at Global, and are also agent tools.

## Agent tools

One switchable set, under *Agent tools* in a place's Settings (`pedroklein__places__tools__*`):

| Tool | Does |
| --- | --- |
| `search` | Searches every workstream (name, path, repos, memory), also those the session isn't in. Read only |
| `read` | Reads one workstream whole |
| `remember` | Rewrites the session's workstream memory |
| `track` / `untrack` | Adds (cloning if needed) or removes a repo of the session's workstream. Needs This device |
| `reference` / `unreference` | Adds (cloning if needed, with a reason) or removes a reference of the session's workstream: a repo, a page, or another workstream |
| `connect` / `disconnect` | Adds or removes a connection between repos of the session's workstream |
| `import` / `export` | Makes or updates places from a folder of `place.json` files; writes a place as one |

Agents can also make places: `pedroklein__places__profile__make`, `pedroklein__places__workstream__make`.

## Offer repos from your plugin

A plugin that knows of repos, such as those of your team's GitHub app, can offer them in **Add**. Its group carries its
name, and its error when it can't answer within 10 seconds.

![Add a repo: one on this device, and two that another plugin offers](images/add-repo.webp)

An Editor who can't use This device can add these too, as nothing is cloned. Your `find` gets who is searching in
`ctx.principal`: return only what they may know of.

As with every plugin, copy the contract instead of importing this one: `RepoSources`, a registry, and
`WorkstreamRepos` and `PlaceNotes` (what each place is for), server-only `local`s, all in [contract.server.ts](https://github.com/PedroKlein/pi-roam-plugins/blob/main/plugins/places/contract.server.ts).
[testing/repo-sources](https://github.com/PedroKlein/pi-roam-plugins/blob/main/testing/repo-sources/server.ts) is a small example.

```ts
contribute(host, myPlugin.id("repos"), (self) => {
	self.contribute(RepoSources, {
		name: "Northwind GitHub",
		find: async (query, ctx) => [{ identity: "github.com/northwind/payments-api", description: "Charges" }],
	});
});
```

`WorkstreamRepos` answers which repos a session's workstream has (`of`), and those of every workstream (`all`), for a
plugin that gives a session access to its repos. It checks nobody's role: keep it to your server code.

## Limits

- `repos` (which uses `gh` for GitHub) and the config folder are read on the Pi's own machine (This device). Choosing a
  config folder, importing, exporting and searching GitHub need Use on it. Editors without it can still add a repo by its
  URL or from another plugin: it is listed, but not cloned. With a sandbox that lists This device's folders, Editors can start sessions in the
  workstream's repos that are already there.
- The index answers only places the caller may see, with their current names. A session's agents are present only in
  their session, so for them it answers every place outside a Private one, and the places their session sits in.
- A model changed by hand on a profile reaches the workstreams below at the next apply, not at once.
- MCP servers that need a token header (not a sign-in) can't be declared yet: `place.json` takes no secrets.
- Roam's stdio MCP servers take no environment variables: wrap the command (`env VAR=… cmd`) when one needs them.
