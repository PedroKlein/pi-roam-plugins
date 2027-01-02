# Repos

Keeps the code your repos depend on next to them, to read. A session in your repo knows which other repos to look into,
at which version and why, whatever you started it for.

![What each repo reads, with a warning that one is behind](images/page.webp)

## When it helps

- **The answer is in someone else's code.** The agent gets the library at the version you use and reads that, not what it
  remembers of another one.
- **You ask twice.** What took the agent a while to find out stays as a note on that repo. The next session reads it
  first.
- **You upgrade.** Once your repo names another version, the page and the agents say so.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/repos`. It needs `git` and the `repos` command
from [tools](https://github.com/PedroKlein/tools), one whose `repos resolve` knows `--at`.

Then make one in a place: its **⋯** menu in the sidebar, **New…**, **Repos**. It serves every session in that place and
below. Give each place whose repos should stay apart its own, such as one for work and one for your own projects.

## Read a repo

Ask for it: "How many lines can a cart hold? Check the library's code." The agent adds the repo to what yours reads,
with a reason, and gets it at the version you use.

![The agent added a repo, searched it and saved a note](images/session.webp)

It belongs to the repo you work in, not to the session. Every later session in a checkout of that repo is told where the
code is, why it matters and how many notes there are. Sessions in other repos hear nothing of it.

You can also press **Add** on the page. **×** takes a repo off the list. Its folder stays. So do its notes while Roam
keeps the list, and adding the repo again brings them back. In a list kept in the repo, they go with the entry.

## Versions

A version is a tag (`1.2.0` also finds `v1.2.0`) or a commit. Each version has a folder of its own, so two repos can read
the same library at different ones. Without a version you read the default branch.

The plugin compares it with the version your repo names in any of its `package.json` and `go.mod` files. When none of them
takes the version you read, the page offers **Read … instead**. A range such as `^1.2.0` takes every version it allows. The
check doesn't look at lock files. It reads a full version, alone or after `^`, `~`, `>=` or `=`, and can't tell for
another range or for a commit.

## Keep the list in the repo

Roam keeps the list until you press **Keep in this repo** on the page. That moves it to `.roam/repos.json` in the repo,
notes included, so everyone who clones the repo has it. The dialog shows the file before you move anything.

![The file, before the list moves into it](images/keep.webp)

From then on the file is the list. Agents and the page change it, and you commit it like any other file; the page says
when it isn't committed yet. **Keep in Roam instead** moves the list back and deletes the file.

![A list kept in the repo, with one private repo left out](images/file.webp)

- A session changes the file of the checkout it works in. What it adds or notes on a branch reaches the others when that
  branch is merged. A checkout without the file uses the one in the repo's default checkout.
- When a public repo reads a private one, that one stays in Roam and the page says so. The plugin asks `gh` whether a
  repo is public, so `gh` has to be signed in. If it can't tell for your own repo, the dialog says so and moves the
  whole list, private ones too.
- A repo that came with a file appears on the page after the first session in it, and **Get it** clones what it reads.
- The plugin never commits, and leaves a file it can't read as it is.

## Share several lists at once

**⋯** on the page saves everything Roam keeps as `repos.json` in a folder you name, and loads one. It holds repos,
versions, reasons and notes, and no folder of your machine. Lists kept in a repo aren't in it: they are shared already.
Next to a `place.json`, one folder shares both with your team. After loading, **Get it** clones a repo you don't have
yet; an agent can do that too.

## Sessions on another machine

A session in a sandbox, or on any machine but the one Pi runs on, clones what it reads there, with that machine's `git`
and its sign-ins. It doesn't need the `repos` command or Use on This device.

- The clones are in `.git/repos` of the checkout the session works in, and go when it goes. They hold one version without
  its history.
- A new session starts without them. The first search of a repo gets it.
- Roam keeps the list. A list kept in the repo's own `.roam/repos.json` isn't read there yet, and nothing says that your
  repo uses another version by now.
- A commit has to be given in full.

## With Places

The plugins don't need each other. A workstream of [Places](../places/README.md) lists the repos you change together, and
its references are what that piece of work needs. What a repo needs whoever works on it belongs here.

## What the agent gets

Every session in a checkout of your repo is told what it reads: each repo's folder, version, reason and number of notes,
and whether your repo uses another version by now. Its tools are `pedroklein__repos__reads__*`:

| Tool | Does |
| --- | --- |
| `add` / `remove` | Puts a repo on the list and gets it, or takes it off |
| `search` | Searches a repo's code at the version you read, with a regular expression. Answers up to 60 lines |
| `notes` | Reads the notes on a repo |
| `note` | Leaves a note of up to 600 characters, with the day and the version, or corrects one |

## Good to know

- The repos are on This device, so adding, searching, moving, saving and loading a list need Use on it. Someone without
  it sees the lists that Roam keeps, can add notes to them and can take a repo off them.
- Reading only is a rule the agents are told, not a lock on the folder.
- Old versions stay on disk. `repos wt` doesn't list them; delete an `@…` folder yourself.
