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

Ask for it: "Check in the library's code how many lines a cart can hold." The agent adds the repo to what yours reads, with
a reason, and gets it at the version you use.

![The agent added a repo, searched it and saved a note](images/session.webp)

It belongs to the repo you work in, not to the session. Every later session in a checkout of that repo is told where the
code is, why it matters and how many notes there are. Sessions in other repos hear nothing of it.

You can also press **Add** on the page. **×** takes a repo off the list; its folder and notes stay, and adding it again
brings the notes back.

## Versions

A version is a tag (`1.2.0` also finds `v1.2.0`) or a commit. Each version has a folder of its own, so two repos can read
the same library at different ones. Without a version you read the default branch.

The plugin compares it with the version your repo names in any of its `package.json` and `go.mod` files. When none of them
takes the version you read, the page offers **Read … instead**. A range such as `^1.2.0` takes every version it allows. The
check doesn't look at lock files, and can't tell for a commit.

## Share it

**⋯** on the page saves everything as `repos.json` in a folder you name, and loads one. It holds repos, versions, reasons
and notes, and no folder of your machine. Next to a `place.json`, one folder shares both with your team. After loading,
**Get it** clones a repo you don't have yet; an agent can do that too.

## With Places

The plugins don't need each other. A workstream of [Places](../places/README.md) lists the repos you change together, and
its references are what that piece of work needs. What a repo needs whoever works on it belongs here.

## Good to know

- Reading only is a rule the agents are told, not a lock on the folder.
- The folders are on the machine Pi runs on, so this is for sessions that work there.
- Old versions stay on disk. `repos wt` doesn't list them; delete an `@…` folder yourself.
