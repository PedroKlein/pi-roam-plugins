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
and shows it on a card. Nothing runs until you press a button there: **Turn on** lets it start by itself, **Try it once**
runs it now and leaves it off, and **Edit** changes anything on the card first.

![An agent's draft: when it starts, what it does, and what it asks for](images/draft.webp)

**Build it by hand** on the Routines page has the same fields. **Model** picks one for this routine's runs; without it
they start with what new sessions in the place start with.

Each routine has a page with its runs, what it does, and its switch. **Run now** starts a run whenever you like.

![A routine's own page: its runs with what came out, and when it starts, what it does and what it may use](images/routine.webp)

## Start from a template

The **Templates** tab of the Routines page has the ones below, those of other plugins, and the ones you keep.

| Template | What it does |
| --- | --- |
| **Review my pull requests** | says what to look at first in the pull requests that wait for your review |
| **Look at new issues** | says what each new issue on GitHub is about, and where in the code to look |
| **Build an issue** | plans an issue with the label `build`, waits for your yes, builds, tests and reviews it on a branch |
| **Weekly digest** | tells people who don't follow every change what was finished this week |
| **New major versions** | says when an npm dependency has a new major version, and what it breaks in your code |
| **Back up a folder** | copies a folder somewhere else every night, with a command |

**Use** asks for what is missing, lets you choose the folder it works in, and shows the whole routine, with your words in
it, before you turn it on.

![Templates, what each may do and what it asks for](images/templates.webp)

![Filling one in: the repository, and the routine as it will run](images/fill-in.webp)

With an agent you only say what you want: when a template fits, it drafts from that one and fills in what it knows. It
sees those of the plugins, and yours once you tick **Agents may use it**. A ticked one can be read by the agents of
everyone on this Pi, in every place.

**Save as template** on a routine's page makes one of yours. Keep it with your templates, download it or copy it; someone
else takes it in with **Import a template**. It leaves out the place, the folder, the model, the person, everything typed
into a blank, and a start after another routine. The rest is there as you wrote it, so read it before you share it: a name
in the text stays a name.

An imported template is text that can run commands on your machine. Nothing of it runs before you press **Turn on** or
**Try it once**, so read what it asks for first.

### Blanks

A blank is what differs from one use to the next. Write `{{repo}}` in the text, or `$repo` in a command, and give the
blank a label and maybe a value or a list of choices.

- One value for all runs is filled in once, on the form.
- **Ask each time it is started** asks at every **Run now**, so one routine serves many cases. When it starts by itself
  the blank has the value from the form, and without one a routine with a start can't be turned on.

In a command a blank is a variable and never part of the script, so write `"$repo"` with the quotes.

## When it starts

A routine can have up to ten starts, such as every weekday morning and also when a session fails.

| Starts | |
| --- | --- |
| **On days of the week**, **On a day of the month**, **Every so often**, **Once** | at a time |
| **When an agent has answered**, **When a session fails**, **When an agent waits for a person** | for the sessions in its place and below |
| **When another routine ends** | in any way, well, or failed |
| **Something new on GitHub** | a pull request, new commits in one, a review asked of you, an issue, a failed check |
| **A command prints something new** | for each new line, such as from GitLab or a feed |

Runs of routines don't count as sessions, so a routine never sets itself off. Sessions that a run starts do count, so don't
give tools that start sessions to a routine that waits for answers.

Issues and pull requests are written by others, and the agent reads them. Somebody could write one that tries to have the
agent do something else, so give such a routine as little as it needs, and limit it to a label that only you can set.

[What starts a routine](docs/starts.md) has the details of each start.

### Only if there is something to do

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

## What it does

Choose one of three:

- **An agent** works in a new session each run. Give it up to 50 **Rounds**, and when it stops early it is told to go on. If
  it isn't done after the last one, the run has failed.
- **A command, no model** runs a shell command in the folder a run would work in, as the person the routine runs as. No
  model, no session, no cost.
- **Several steps** is for work that one agent shouldn't do alone: agents, commands and your approval, one after the
  other, and back again when something isn't good enough. See [Several steps](docs/steps.md).

![A plan that waits for a yes in the Inbox](images/approve.webp)

What a command prints is the result, and the last line is what the list shows. When it prints nothing, there was nothing to
do. An error code, or going past the time limit, means that it failed. What started the run is in `$ROUTINE_TEXT`.

Banned commands and [Guard](../guard/README.md) don't look at a command, since you see all of it before you turn it on. One
that Pi's restart cuts off isn't run again by itself.

## Hear what came out

Under **Tells**, choose who gets a result: your Inbox, a session in the same place, or nobody, and then it is only on the
routine's page. Choose when, too: when there is something to say, always, or only when it failed.

![A result in the Inbox, with what to look at first](images/result.webp)

The Inbox is the one of the person the routine runs as, and a result nobody opens leaves it after a week. In a session, the
agent reads the result and goes on with it, so that costs a model answer each time.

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

A run stops after 30 minutes of work or one dollar, unless you say otherwise. It is stopped once it is past its limit, so it
can cost a little more. The limits are for the whole run, also one with many steps. Time spent waiting for your answer
doesn't count, but a question nobody answers for 8 hours fails the run.

## Where it works

A routine works where new sessions of its place do. **Works in** gives it another folder, on this device, in a sandbox or
on any other machine that Pi knows.

It does one run at a time, and the next ones wait. **Runs at the same time** lets up to ten go on together, and with **Own
copy of the code** each of them works on a branch of its own, away from the folder you work in.

[Where runs work](docs/where-runs-work.md) has the details, also on what stays behind after a run.

## When it pauses itself

When the model fails in the middle of a run, the run goes on once by itself after a minute; a second failure ends it.

After three failures in a row a routine pauses and asks in the Inbox: try again, or leave it off. The number is yours to
change.

![A routine that paused itself, with why and what to do about it](images/paused.webp)

## Let agents start it

With **Agents here may start it**, an agent in the same place can start the routine while it is on, as it would use a
tool, with values for the blanks that are asked for each time. Agents are told the names of the routines they may start,
up to ten of them, so ask for the work in your own words. The agent hears how the run ended. The run keeps the routine's
own limits and runs as the person who turned the routine on, so give this only to a routine whose work anyone in the
place may ask for. A run can't start other routines this way.

## Wake a session up later

"Check the build in ten minutes" needs no routine. The session wakes itself up, once or again and again for up to a week,
and a line under the message box says when. **Now**, **+10 min** and **Stop** change it.

![A session that looks at the build again in ten minutes](images/wake-up.webp)

## With several people

A routine runs as whoever turned it on, with their access to the machine. Everyone who can open the place sees its
routines and runs, Participants can start and stop a run, and Editors can make and change them. Any Editor can answer when
a run asks for an approval, or when a routine paused itself.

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

[Routines in code](docs/in-code.md) has examples of drafts, and how another plugin adds its own starts, work and templates.

## Limits

- The sidebar's **Routines** page is for people with a role on the whole Pi. Someone invited to one place finds its
  routines there.
- At most 20 runs of a routine wait in line. What starts more than that is dropped.
- A routine's page keeps the last 50 runs that ended.
- No start comes from the web by itself: Pi goes and looks. Mail and chat take a command that lists them, or a plugin that
  brings such a start.
- A run that only reads can't list a folder, since Pi's only tool for that is a command.
- Steps go one after the other, never side by side, and there is no other choice in between than going on or back.
- Routines need Pi running. On a Mac that sleeps, they wait until it wakes. All the times they missed start one run, not one
  each.
