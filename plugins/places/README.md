# Places

Places for the way you work across many repos. A place has no folder of its own. It knows its repos, how they connect
and what was decided last week, and every session you start in it knows that too.

In Pi the plugin is called **Profiles and Workstreams**, after the two kinds of place it adds:

- A **Workstream** is one piece of work, with its own **memory** and the **repos** it works on.
- A **Profile** is a context such as Work or Quick. Its settings reach every session below it.

![A workstream: its message box, memory, repos and links](images/workstream.webp)

Profiles hold profiles and workstreams. Workstreams hold workstreams, never a profile.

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

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/places`. It needs the
[`repos` CLI](https://github.com/PedroKlein/tools) for repos, and `gh` for those on GitHub.

## Make your places

1. Press **New** in the sidebar, then **Profile**.
2. On the profile's page press **New workstream** and give it a name.
3. On the workstream's page press **Add** next to **Repos**: search, or paste a repo's URL.

Agents can make them too. The [Guide](../guide/README.md#make-places-with-an-agent) plugin has a setup where one asks
what you work on and makes the workstreams. If you have them in a folder already, [import it](#import-and-export).

## The place's page

Each profile and workstream opens on one page: a message box to start a session there, then what the place holds.

- A workstream shows its **Memory**, edited in place, and its **Repos**, each opening to its connections. **Map** draws
  the repos and how they connect, those of another workstream in a frame with its name.
- **Links** lists the pages it needs, each opening in a new tab.
- **Connected workstreams** lists the ones it connects with and why, from either side.
- A profile shows its **Workstreams**, with their repos and sessions counted. **Map** draws how all of those below it
  connect.
- **What sessions get** has the instructions, skills and model, and what a profile above gives to read. Each opens to
  the places it comes from, top down.

![The repos of a workstream and how they connect, one of them in another workstream](images/map.webp)

![The workstreams of a profile and how they connect](images/workstreams.webp)

![The instructions a session gets, and which place each comes from](images/instructions.webp)

On a phone there are only the lists.

<img src="./images/phone.webp" alt="A workstream on a phone" width="300">

### Start in the right repo

A session works in one folder and gets that folder's `AGENTS.md` and skills. On a workstream's page, name a repo in the
message ("fix the retry bug in orders-api") and the session starts in it. **Starts in**, below the message box, shows
where before you send. Click it to pick another repo or any folder.

![The message names a repo, and the session will start in it. The menu also has the repos that are only on GitHub](images/start.webp)

- It looks for the repo's name as a whole word. With several, the first one named counts.
- With none, the session starts where the place's Session defaults say. A workstream that an agent or an import makes
  with repos gets Session defaults for the first one on this device. One you make by hand uses those above it, until you
  give it its own.
- What you pick stays, whatever you type. **Undo** goes back to the message.
- A repo that is only on GitHub is cloned with `repos` when the session starts, if you pick it. Naming it in the message
  doesn't clone anything. If the clone fails, you get your message back with the reason.
- **Find another repo…** adds one the workstream doesn't have yet, from this machine or from GitHub, and picks it.
- You get Roam's own message box, without this, while the workstream has no repos, or when you may use neither This
  device nor a sandbox. Roam's start screen doesn't have it either.

With the [Sandboxes](../sandboxes/README.md) plugin, **Runs on** next to it says which machine the session gets: This
device, where it works in your own folder, or a sandbox, where it works on a copy.

![Runs on: This device, or one of two sandboxes](images/runs-on.webp)

It begins with the machine of the place's Session defaults and keeps it whichever repo you name or pick. Where This
device is disabled and there is one sandbox, it says so and there is nothing to choose.

### Let participants start sessions

Roam lets only Editors start sessions. With the [Sandboxes](../sandboxes/README.md) plugin, an Admin can let
Participants do it too: **Who can start sessions…** in the ⋯ menu of a workstream, or of a profile for every workstream
in it. It is off until then.

![The switch that lets participants start sessions](images/who-starts.webp)

A Participant then gets a message box on the workstream's page. Their session always runs in the sandbox that the
place's Session defaults name, with the model they name, and never on This device. If the message names a repo of the
workstream that is already on This device and the sandbox lists it, the session starts on a copy of it.

![A participant's message box: the sandbox is the only choice](images/participant.webp)

- They stay Participants in their session: they can write, stop it and read its files. Its model, settings and terminal
  stay with Editors. Everyone in the workstream sees it.
- Without a sandbox in Session defaults, or once that sandbox is deleted, nobody but Editors can start one, and the page
  says why.
- Each session costs model use and a container, and there is no limit on how many a Participant starts.
- Participants reach whatever the sandbox does: its variables, its network and the repos it can copy.

### Talk to a coordinator

With the [Coordinator](../coordinator/README.md) plugin, the message box can also go to the workstream's coordinator,
one long chat that hands the work to other sessions.

## What a workstream holds

- **Memory**: one Markdown text, up to 50,000 characters, in the prompt of every session in the workstream. Agents
  rewrite it whole when they learn something a later session needs. **Edit** opens it to type in. Several people can at
  once, and an agent's rewrite keeps what others changed since it read the text. A workstream inside another gets only
  its own.
- **Repos**: the ones it works on. **Add** searches this machine and the repos that
  [other plugins offer](#offer-repos-from-your-plugin). When you ask, it also searches yours and your orgs' on every
  account `gh` is signed in to. A repo from GitHub or a URL is cloned; one that another plugin offers is only listed.
- **References**: repos to read, not to change (an API, a library), each with a reason. They are in the list of repos,
  marked "to read". Agents and `place.json` add them. For code that a repo depends on, whoever works on it, use the
  [Repos](../repos/README.md) plugin.
- **Links**: pages to read (a ticket project, a wiki page, a dashboard), each with a name and a reason. Prompts get the
  name, address and reason, not the page, so keep to the few that the work keeps needing. A link gives no access: agents
  open it with the tools or skills they have there, which the reason can name. A link about one repo also shows with
  that repo's connections.
- **Connections**: how two repos relate, `from` `kind` `to` (`depends-on`, `deploys-to`, `configures`, `shared-lib`,
  `imports`, `consumes`, `related`), with a note. Agents and `place.json` add them. Notes about one repo belong in the
  memory.
- **Connected workstreams**: a connection between repos of two workstreams connects the workstreams. **Connect** adds
  one by hand, with a reason, for what no repo connection says. Both workstreams show it, and only the one that made it
  can remove it.

The references, links and connections in a profile's `place.json` reach every session below it.

A session's prompt also names the workstreams around its own, with their repos: those it sits in, with what they read
and connect, those inside it, and those it connects with. Their memory isn't in the prompt; agents read it with the
`read` tool.

Adding and removing repos takes Editor. Participants can change the memory, links and connections.

## Config folder

A place can keep its settings in a folder, which is then the one place they come from:

```text
instructions.md            the place's Instructions, for every session below, after those of the places above
skills/<name>/SKILL.md     listed for those sessions: name, description and where to read it
place.json                 the settings that Roam's own items are made from
```

A place gets its folder when you [import it](#import-and-export), or when an agent makes the place with a
`configFolder`. The page shows the folder but has no field to set it. It is a path (`~/` works) or `host/owner/repo/…`,
a folder inside a repo. That one is found wherever the machine has the repo, so the same place works on all of yours.

Config folders stack: a session gets every one above it, outermost first. When two have a skill of the same name, the
nearest counts. A skill without a description isn't listed, and `disable-model-invocation` has no effect here.

`place.json` sets MCP servers, the model, and switches for skills, `AGENTS.md` files and agent tools. For a workstream
it also names the repos, references and connections, which only an import reads. See [place.json](docs/place-json.md)
for every key and when it is applied.

```json
{
	"id": "checkout",
	"kind": "workstream",
	"name": "New checkout",
	"repos": ["github.com/northwind/storefront", "github.com/northwind/orders-api"],
	"model": { "model": "heavy-1", "thinking": "medium" }
}
```

**Apply place.json again**, in the place's **⋯** menu, reads the settings once more and says what changed:

![place.json applied again on a profile: nothing changed](images/profile.webp)

### Import and export

Both are in the **⋯** menu of a place's page. They take Editor at Global and Use on This device, from agents too.

- **Import places here…** makes a place from a folder with a `place.json`, right below the one you are on, and one
  inside it for every subfolder that has a `place.json`. Each keeps its own folder as config folder. Global has no such
  menu: for a place right below it, an agent can use the `import` tool.
- A place imported before, with the same `id`, is updated instead. Its settings, repos, references, links and
  connections become the file's, also where you changed them on the page. Its name stays.
- A `memory.md` in the folder becomes the workstream's memory if it has none.
- A `place.json` can start programs on this machine (its `mcp` servers), and the instructions and skills steer your
  agents. Read a folder someone gave you before you import it.
- **Export this place…** writes the place and those inside it to `<folder>/<name>/`, as the same files, with `memory.md`
  only if you ask for it. A place without an `id` gets one.

## Agent tools

One set of switches, **Profiles and Workstreams** in a place's Settings (`pedroklein__places__tools__*`):

| Tool | Does |
| --- | --- |
| `search` | Searches the workstreams by name, path, repos and memory. Answers up to 20, each with the start of its memory |
| `read` | Reads one workstream whole |
| `remember` | Rewrites the memory of the session's workstream |
| `track` / `untrack` | Adds a repo to the session's workstream, cloning it if needed, or removes it. Needs This device |
| `reference` / `unreference` | Adds or removes something to read, with a reason: a repo (cloned if needed), a page or another workstream |
| `connect` / `disconnect` | Adds or removes a connection between two repos |
| `import` / `export` | Makes or updates places from a folder, or writes a place to one |

`search` and `read` reach every workstream in this Pi that isn't in a Private place, also ones that you can't open
yourself. Keep what not everyone may know in a Private place, or out of the memory.

Agents make places with `pedroklein__places__profile__make` and `pedroklein__places__workstream__make`.

## Offer repos from your plugin

A plugin that knows of repos, such as those of your team's GitHub app, can offer them in **Add**. Its group carries its
name, and its error when it can't answer within 10 seconds.

![Add a repo: one on this device, and two that another plugin offers](images/add-repo.webp)

An Editor who can't use This device can add these too, as nothing is cloned. Your `find` gets who is searching in
`ctx.principal`: return only what they may know of.

As with every plugin, copy the contract instead of importing this one: `RepoSources`, a registry, and `WorkstreamRepos`
and `PlaceNotes` (what each place is for), server-only `local`s, all in
[contract.server.ts](https://github.com/PedroKlein/pi-roam-plugins/blob/main/plugins/places/contract.server.ts).
[testing/repo-sources](https://github.com/PedroKlein/pi-roam-plugins/blob/main/testing/repo-sources/server.ts) is a
small example.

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

- Repos and config folders are on the machine Pi runs on (This device). Searching GitHub, cloning, importing and
  exporting need Use on it. Editors without it can still add a repo by its URL, which lists it without cloning.
- With a sandbox that lists This device's folders, Editors without This device can start sessions in the workstream's
  repos that are already there.
- Agents in a sandbox can't change the workstream's repos, and ask you to.
- A model you change by hand on a profile reaches the workstreams below it at the next apply, not at once.
