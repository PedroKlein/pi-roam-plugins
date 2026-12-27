# Routines

Work that starts by itself: every weekday morning, once next Friday, or when something happens. You see all of it on one
page, and each routine says what its runs may do.

![Every routine by place, with its last result, when it comes next, and its switch](images/routines.webp)

## When it helps

- **Looking for you.** "Every weekday at 8:30, see if a dependency has a new major version and say what it breaks."
- **Work that repeats.** Sort new issues every hour, write a digest on Fridays, check the links of a thesis on Sundays.
- **Work until it is done.** Give a run several rounds, and one that stops early is told to go on.
- **Coming back in ten minutes.** Tell the agent to check the build later, and the session wakes itself up.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/routines`.

## Make a routine

Say what should happen, and when: on the **Routines** page, or to the agent in any session. The agent drafts the routine
and shows it on a card. Nothing runs until you press **Turn on**. **Try it once** runs it now and leaves it off, and
**Edit** changes anything on the card first.

![An agent's draft: when it starts, what it does, and what it asks for](images/draft.webp)

**Build it by hand** on the Routines page has the same fields.

## Follow one

![A routine with its runs, when it starts, what it does and may use, and its note](images/routine.webp)

A routine is a place, so it has people, instructions and settings like any other. Each run is a session in it: open one
to read what the agent did, or to carry on with it. The last 20 runs keep their sessions, older ones go to the archive.

One run goes at a time. When Pi was off or the machine slept through a time, the routine runs once when it is back, not
once for every time it missed.

## Start when something happens

Instead of at a time, a routine can start when something happens in Pi:

| Starts | What the run is told |
| --- | --- |
| **When an agent has answered** | its session and what it said |
| **When a session fails** | its session |
| **When an agent waits for a person** | its session |
| **When another routine ends** | how it ended, its result and its session; pick any end, a good one or a failure |

The first three count for every session in the routine's place and below it. Private sessions don't, since a run is open to
everyone in the place, and neither do the runs of routines, so a routine never sets itself off. A run that starts other
sessions still can, so don't give those tools to a routine that waits for answers.

Routines that follow each other make a chain: one collects, the next one writes, a third one tells you when either
failed. A circle of them is refused. Routines look around every five seconds, so a start takes a moment.

## Only if there is something to do

A run costs money even when it finds nothing. Give the routine a check: a command that runs first, on the machine and in
the folder a run would work in, as the person the routine runs as.

| The command | What happens |
| --- | --- |
| prints something | A run starts, and is told what was printed. |
| prints nothing | No run, no model, no cost. The page says when it was checked last. |
| ends with an error message, or takes over a minute | The run counts as failed. |

`gh pr list --search review-requested:@me` starts a run while a review waits for you. With **Only when it prints
something new** it starts one only when the output differs from what the last run that went well was told.

**Run now** starts a run whatever the check says. The check runs even when the routine itself only reads files, and
banned commands and [Guard](../guard/README.md) don't stop it, so read it on the card before you turn a routine on.

## What a run may use

| On the machine | |
| --- | --- |
| **Read files only** | The default. No changes and no commands. |
| **Edit files** | Also writes files. |
| **Run commands** | Also runs commands, except the banned ones. |

- **Banned commands** are named by how they start, such as `git push`. They are found inside longer commands too, but a
  list of names can't stop someone who tries: a script file can still call `git push`. What must never happen needs
  other rights on the machine.
- **Other tools** are off until you name them.
- This holds for the run's subagents and scripts too. [Guard](../guard/README.md) keeps asking on top of it.
- **Memory** is one note that each run can change and the next one reads. It is off by default.

A run stops after 30 minutes of work or one dollar, unless you say otherwise. Time spent waiting for your answer doesn't
count, but a question nobody answers for 8 hours fails the run.

## When it pauses itself

When the model fails in the middle of a run, the run goes on once by itself after a minute; a second failure ends it.

After three failures in a row a routine pauses and asks in the Inbox: try again, or leave it off. The number is yours to
change.

![A routine that paused itself, with why and what to do about it](images/paused.webp)

## Wake a session up later

"Check the build in ten minutes" needs no routine. The session wakes itself up, once or again and again for up to a week,
and a line under the message box says when. **Now**, **+10 min** and **Stop** change it.

![A session that looks at the build again in ten minutes](images/wake-up.webp)

## With several people

A routine runs as whoever turned it on, with their access to the machine. Everyone who can open the place sees its
routines and runs, Participants can start and stop a run, and Editors can change it.

When the person it runs as loses the place, it pauses and asks the Editors. One of them takes it over with **Run it as
me**.

## On a phone

<img src="./images/phone.webp" alt="All routines on a phone" width="300">

## What the agent gets

| Tool | What it does |
| --- | --- |
| `pedroklein__routines__desk__draft` | drafts a routine, or a change to one, for a person to turn on |
| `pedroklein__routines__desk__list` | the routines of this place and how their last runs went |
| `pedroklein__routines__rules__finish` | in a run: says that it is done, that there was nothing to do, or that it failed |
| `pedroklein__routines__rules__remember` | in a run: replaces the note for the next one |
| `pedroklein__routines__wake_up__later` | wakes this session up later, once or repeatedly |
| `pedroklein__routines__wake_up__stop` | takes that back |

```js
await tools.pedroklein__routines__desk__draft({
	name: "Release check",
	prompt: "See if a main dependency has a new major version. Say what it breaks here.",
	when: { kind: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], at: "08:30" },
	level: "commands",
	bans: ["git push", "npm publish"],
	check: { command: "npm outdated --parseable", changed: true },
	needs: "It asks npm for the newest versions.",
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

## Limits

- The sidebar's **Routines** page is for people with a role on the whole Pi. Someone invited to one place finds its
  routines there.
- The page makes and edits routines that run an agent. Those with another plugin's parts are put together in code.
- A routine has one start: a time or something that happens, not both.
- Nothing starts from the web, mail or chat yet. That takes a plugin with a `Trigger`.
- A run that only reads can't list a folder, since Pi's only tool for that is a command.
- Routines need Pi running. On a Mac that sleeps, they wait until it wakes.
