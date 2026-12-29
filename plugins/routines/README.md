# Routines

Work that starts by itself: every weekday morning, once next Friday, or when something happens. You see all of it on one
page, each routine says what its runs may do, and what they find comes to your Inbox. One that works can be a template
for others to fill in.

![Every routine by place, with its last result, when it comes next, and its switch](images/routines.webp)

## When it helps

- **Looking for you.** "Every weekday at 8:30, see if a dependency has a new major version and say what it breaks."
- **Work that repeats.** Sort new issues every hour, write a digest on Fridays, check the links of a thesis on Sundays.
- **Work until it is done.** Give a run several rounds, and one that stops early is told to go on.
- **The same work for something else.** Fill in another repository and the routine is yours, or hand it to someone as a
  file.
- **Work with several hands.** One agent plans, you say yes, another builds it, a command runs the tests, a third one
  reviews.
- **Plain scripts.** A backup every night needs no agent, and costs nothing.
- **Coming back in ten minutes.** Tell the agent to check the build later, and the session wakes itself up.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/routines`.

## Make a routine

Say what should happen, and when: on the **Routines** page, or to the agent in any session. The agent drafts the routine
and shows it on a card. Nothing runs until you press **Turn on**. **Try it once** runs it now and leaves it off, and
**Edit** changes anything on the card first.

![An agent's draft: when it starts, what it does, and what it asks for](images/draft.webp)

**Build it by hand** on the Routines page has the same fields. **Model** picks one for this routine's runs; without it
they start with what new sessions in the place start with.

## Start from a template

The **Templates** tab of the Routines page has a few that come with the plugin, those of other plugins, and the ones you keep. **Use** asks for
what is missing, lets you choose the folder it works in, and shows the whole routine, with your words in it, before you
turn it on.

![Templates, what each may do and what it asks for](images/templates.webp)

![Filling one in: the repository, and the routine as it will run](images/fill-in.webp)

With an agent you only say what you want: when a template fits, it drafts from that one and fills in what it knows. It
sees those of the plugins, and yours once you tick **Agents may use it**. A ticked one can be read by the agents of
everyone on this Pi, in every place.

**Save as template** on a routine's page makes one of yours. Keep it with your templates, download it or copy it; someone
else takes it in with **Import a template**. It leaves out the place, the model, the person and everything typed into a
blank. The rest is there as you wrote it, so read it before you share it: a name in the text stays a name. A start after
another routine stays behind too.

An imported template is text that can run commands on your machine. Nothing of it runs before you press **Turn on**, so
read what it asks for first.

## Blanks

A blank is what differs from one use to the next. Write `{{repo}}` in the text, or `$repo` in a command, and give the
blank a label and maybe a value or a list of choices.

- One value for all runs is filled in once, on the form.
- **Ask each time it is started** asks at every **Run now**, so one routine serves many cases. When it starts by itself
  the blank has the value from the form, and without one a routine with a start can't be turned on.

In a command a blank is a variable and never part of the script, so write `"$repo"` with the quotes.

## Run a command instead of an agent

**A command, no model** runs a shell command in the folder a run would work in, as the person the routine runs as. No
model, no session, no cost.

| The command | What the run says |
| --- | --- |
| prints something | Done. The last line is what the list shows, all of it is the result. |
| prints nothing | Done, with nothing to say. End it with an `echo` to have a line in the list. |
| ends with an error code, or goes past the time limit | Failed. |

Banned commands and [Guard](../guard/README.md) don't look at it, since you see the whole command before you turn it on.
A command that Pi's restart cuts off isn't run again by itself.

## Several steps, and a yes in between

**Several steps** is for work that one agent shouldn't do alone. A run does up to twelve steps, one after the other:

| Step | What it does |
| --- | --- |
| **An agent** | Works in a session of its own, with its own access to the machine, and its own model if you pick one. |
| **A command** | Runs without a model. An error code means that it isn't good enough. |
| **Approval** | Shows you in the Inbox what the step before said, and waits. |

![Three steps: an agent plans, a person approves, a command tests](images/steps.webp)

Each agent is told what the steps before it said, not all they did, so ask a step to report what the next one needs. A
command finds the last of it in `$step_text`.

A command or an agent can **send the work back** to an earlier step when it isn't good enough, three times unless you
change it. After that the run has failed. The step it goes back to is told what was wrong and does its work again, in a
new session.

At an approval you go on, send it back with a comment, or stop the run. Nobody's time limit runs while it waits. After
seven days without an answer the run has failed.

![A plan that waits for a yes in the Inbox](images/approve.webp)

The routine's page shows how far a run is, and each step opens its session. A run keeps the steps it started with, also when
you change the routine meanwhile. Limits on time and cost are for the whole run, so give one with many steps more of both.

The template **Build an issue** has all of this: put the label `build` on an issue, say yes to the plan, and find the tested
and reviewed work on a branch. It never pushes. **Run now** takes the newest open issue with that label.

## Hear what came out

Under **Tells**, choose who gets a result: your Inbox, a session in the same place, or nobody, and then it is only on the
routine's page. Choose when, too: when there is something to say, always, or only when it failed.

![A result in the Inbox, with what to look at first](images/result.webp)

The Inbox is the one of the person the routine runs as, and a result nobody opens leaves it after a week. In a session, the
agent reads the result and goes on with it, so that costs a model answer each time.

## Let agents start it

With **Agents here may start it**, an agent in the same place can start the routine while it is on, as it would use a
tool, with values for the blanks that are asked for each time. Agents are told the names of the routines they may start,
up to ten of them, so ask for the work in your own words. The agent hears how the run ended. The run keeps the routine's
own limits and runs as the person who turned the routine on, so give this only to a routine whose work anyone in the
place may ask for. A run can't start other routines this way.

## Start when something happens

A routine can have up to ten starts, such as every weekday morning and also when a session fails. Each is a time, or
something that happens in Pi:

| Starts | What the run is told |
| --- | --- |
| **When an agent has answered** | its session and what it said |
| **When a session fails** | its session |
| **When an agent waits for a person** | its session |
| **When another routine ends** | how it ended, its result and its session; pick any end, a good one or a failure |

The first three count for every session in the routine's place and below it. Private sessions don't, since a run is open to
everyone in the place, and neither do the runs of routines, so a routine never sets itself off. A run that starts other
sessions still can, so don't give those tools to a routine that waits for answers.

### For something new on GitHub

**Something new on GitHub** starts a run for each new pull request, new commits in one, a review that is asked of you, a
new issue, or a failed check. Limit it to a label or a branch, so that putting the label `agent` on an issue hands it to
your routine. Pi asks every minute with the `gh` of the person the routine runs as, so nothing has to reach your machine
from outside. Install `gh` there and sign in once with `gh auth login`.

### For each new line of a command

**A command prints something new** is for everything else: GitLab, a feed, a folder of scans. It runs a command every few
minutes, and each line that wasn't there before starts a run, which is told that line.

What is there when you turn the routine on starts nothing, and neither does what came while it was off. What came while Pi
was closed does. When it can't look, the routine's page says why. For many starts at once, see
[several runs at once](#several-runs-at-once).

Issues and pull requests are written by others, and the agent reads them. Somebody could write one that tries to have the
agent do something else, so give such a routine as little as it needs, and limit it to a label that only you can set.

### One after the other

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

## Where it works

A routine works where new sessions of its place do. **Works in** gives it another folder, on this device or on any other
machine that Pi knows, such as an SSH host you added under Settings,
Machines. Its runs, its check, what it watches and each run's own copy of the code are all there.

The person it runs as needs the right to use that machine. While the machine can't be reached, runs fail, and after three
the routine pauses and asks. A template doesn't carry the folder, since that is yours.

A folder on **Sandbox**, from the [Sandboxes](../sandboxes/README.md) plugin, gives each run a new container with its own
copy of the code, so several runs can go on there at the same time without **Own copy of the code**. Only one agent per
run can work there: a routine with a command, several steps, an "only if" check or a start from what a command prints
isn't saved. Starts from GitHub work, and `gh` is asked on this device. In a place where this device is disabled they can't
look, and the routine's page says so.

## Several runs at once

A routine does one run at a time, and the next ones wait. **Runs at the same time** lets up to ten go on together, for a
routine that starts often or that agents ask a lot of.

With **Own copy of the code** each run works in a git worktree of its own, on a new branch from the last commit. Nothing it
does touches the folder you work in. Runs that change files need this to go on at the same time; those that only read, and
commands, don't.

- The worktree is beside your repository, as `shop-fix-the-links-1a2b3c4d` for `shop`, on the branch
  `fix-the-links-1a2b3c4d`. The page of the routine names the branch of each run.
- What a run commits stays on its branch. Pushing it or opening a pull request is up to the run or to you.
- A command's worktree goes when it ends, an agent's with its session: a routine keeps the last 20. A worktree with changes
  that are in no commit is never removed, and a branch only when it has no commit of its own.
- Deleting the routine leaves its worktrees where they are (`git worktree remove`).
- With **Memory**, the run that writes last wins.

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
routines and runs, Participants can start and stop a run, and Editors can make and change them.

When the person it runs as loses the place, it pauses and asks the Editors. One of them takes it over with **Run it as
me**.

## On a phone

<img src="./images/phone.webp" alt="All routines on a phone" width="300">

## What the agent gets

| Tool | What it does |
| --- | --- |
| `pedroklein__routines__desk__draft` | drafts a routine, or a change to one, for a person to turn on |
| `pedroklein__routines__desk__templates` | the templates a draft can start from, and what each asks for |
| `pedroklein__routines__desk__run` | starts a routine that agents may start, and hears how it ended |
| `pedroklein__routines__desk__list` | the routines of this place and how their last runs went |
| `pedroklein__routines__rules__finish` | in a run: says that it is done, that there was nothing to do, or that it failed |
| `pedroklein__routines__rules__remember` | in a run: replaces the note for the next one |
| `pedroklein__routines__wake_up__later` | wakes this session up later, once or repeatedly |
| `pedroklein__routines__wake_up__stop` | takes that back |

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

await tools.pedroklein__routines__desk__draft({
	template: "New major versions",
	values: [{ key: "folder", value: "web" }],
});
```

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

A plugin can also bring templates, for people and agents alike: contribute them to `RoutineTemplates` from
[contract.server.ts](https://github.com/PedroKlein/pi-roam-plugins/tree/main/plugins/routines/contract.server.ts) in your
server part. Give each a name of its own, since a second one with the same name is left out.

## Limits

- The sidebar's **Routines** page is for people with a role on the whole Pi. Someone invited to one place finds its
  routines there.
- The page makes and edits routines that run an agent, a command or several steps. Those with another plugin's parts are put together in code.
- No start comes from the web by itself: Pi goes and looks. Mail and chat take a command that lists them, or a plugin with a
  `Trigger`.
- A run that only reads can't list a folder, since Pi's only tool for that is a command.
- Steps go one after the other, never side by side, and there is no other choice in between than going on or back.
- Routines need Pi running. On a Mac that sleeps, they wait until it wakes.
