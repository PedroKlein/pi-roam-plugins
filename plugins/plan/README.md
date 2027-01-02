# Plan

Agents keep a plan of the steps to a goal. You can watch it, change it and do your part of it.

![The plan beside the chat: what the agent does now, your step, and what comes next](images/plan.webp)

## When it helps

- **Long work.** One look says what is done, what is going on and what is left, without reading the conversation.
- **Work that needs you in the middle.** "Create the API key" is a step of yours. It waits in your Inbox while the agent
  goes on with the rest.
- **Changing course.** Leave a note on a step or add one. The agent reads it before it goes on.
- **Work larger than a session.** Several sessions share one plan and each takes a step.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/plan`.

## Follow a plan

Agents make a plan by themselves for work of several steps, not for a short task. You can also ask for one. It belongs
to the session whose agent made it and goes where the session goes. There is no plan per folder.

- **The line** under the message box says where the plan stands: what the agent does now and what is next, that it is
  stuck, that only your step is left, or that it finished. When the agent stopped before the end, **Continue** sends it
  on.
- **The plan** opens beside the chat from that line. A step opens to what counts as done, what it leads to and what came
  out, with a note to the agent, which reads it at its next step. The menus mark a step done, skip it, put it back, or
  end the plan. You can add steps, for the agent or for a person.
- **The conversation** keeps what happened: a card when the plan is made, changes course (with the reason) and finishes
  (with every result), and a quiet line for each step.

![A note to the agent on the step it works on](images/note.webp)

![The finished plan with what came out of each step](images/finished.webp)

## Do your step

Your steps arrive in the Inbox and in the conversation once the steps before them are done, with an answer to give back
or **I can't do this**. The agent carries on with the rest meanwhile. **Done** in the plan does the same.

![Your step in the Inbox, with an answer for the agent](images/inbox.webp)

## With several people

A step is for the agent, for anyone here, or for one person. Anyone's step is asked of everyone who may send messages in
the session, and the first answer counts. A named person's step is asked of them alone; the others see **Waiting for
Ben**. Notes, answers and finished steps carry the name of who wrote or did them, for the agent too.

A step you give to someone shows in their plan at once. Their Inbox asks for it once the agent next updates the plan.

## Share a plan between sessions

Work larger than a session gets a plan in a place above, such as a [workstream](../places/README.md). It shows in the
sidebar there. Each free step has **Start a session**, whose agent takes the step and keeps its own plan for it, so the
shared one shows who works on what and how far they are. A step belongs to one session at a time.

![A plan of a whole project: one session is on the first step, one step is Ben's](images/shared.webp)

## Watch a script run the plan

For many alike pieces of work the agent can write a script that runs the plan. The script gives each piece to a subagent,
four at a time, and goes on when they are all done. Ask for it in words such as "write a script that runs the plan". With
only "one subagent per file", agents tend to start subagents without a plan. In the plan you see:

- **The step** says how many are done, with a row for each subagent at work and its last words. Press a row's name to
  read along. The rest is folded.
- **See the script** shows what the agent wrote. You can read it, not change it.
- **Stop** ends the script and its subagents. What was done stays done.

![A script runs a step: 9 of 16 plugins done, four subagents at work](images/script.webp)

The script can wait for you before it goes on. Read what came out, then **Go on**, or write what should change and
**Send back**: the script works on it and asks you once more.

![The script waits for you to look over the changes](images/script-review.webp)

When a subagent fails, the others go on, and the later steps wait. **Continue** asks the agent to run only the failed
ones again.

![A stopped script: 14 of 16 done, two failed, with the reasons](images/script-stopped.webp)

## Follow a template

A template is a plan's steps, ready to follow again. Three come with Plan:

| Template | Its steps |
| --- | --- |
| **Review a big change** | One subagent reads the change, three look from a side each, one sees every finding happen. You choose what to fix. The agent fixes that, looks once more, and stops. |
| **Simplify a folder** | Subagents find code that can go and check that nobody uses it. You choose, the agent removes it. |
| **Same change in many files** | One subagent finds the files, one changes each of them, four at a time. You look it over. |

Type `/` in an empty message box and pick one, or open **Plan templates** from the command menu. Say what it is for, such
as a pull request or a folder. You can also ask for one in your own words.

![The templates: three that come with Plan, and one saved from a plan](images/templates.webp)

The steps for subagents run by themselves, up to the first step that is yours. After your answer the agent does the
rest itself, as in any plan.

![A review that follows a template: three subagents look from a side each](images/follow.webp)

With [Findings](../findings/README.md), the first two templates put what they found on one list, and you choose there.

**Save as template** on a finished plan keeps its steps for the next time, under the plan's name. Everyone in this Pi can
use it, and so can their agents. Only you can remove it. Notes, results, names of people and skipped steps stay behind.

![A finished plan, with the offer to keep its steps](images/save.webp)

## On a phone

<img src="./images/phone.webp" alt="The plan on a phone" width="300">

## What the agent gets

Eight tools. `run`, `wait` and `follow` are only in the session's main conversation, the first two for its scripts. The
others are in every conversation of the session, subagents too:

| Tool | What it does |
| --- | --- |
| `pedroklein__plan__plan__make` | makes a plan here, or in the place given as `workspace` |
| `pedroklein__plan__plan__step` | says where a step stands: `doing`, `stuck`, `done`, `skipped`, or `todo` to put it back, with a note |
| `pedroklein__plan__plan__change` | adds, edits and skips steps, with the reason |
| `pedroklein__plan__plan__read` | reads a plan in full |
| `pedroklein__plan__plan__run` | gives a step, or a `part` of it, to a subagent and answers what it said |
| `pedroklein__plan__plan__wait` | shows a person what came out and answers `{ go, said, by }` |
| `pedroklein__plan__plan__templates` | lists the templates |
| `pedroklein__plan__plan__follow` | makes a plan from a template and runs its first steps with subagents |

```js
await tools.pedroklein__plan__plan__make({
	title: "Add a sign-in page",
	steps: [
		{ id: "page", title: "Build the sign-in page", doneWhen: "A wrong password has a test" },
		{ id: "key", title: "Create the key for the mail service", yours: true },
		{ id: "text", title: "Write the mail's text", who: "Ben" },
		{ id: "open", title: "Open the pull request", after: ["page", "key", "text"] },
	],
});
```

A script that runs a plan is an ordinary code mode script. The step it waits at is made with `review: true`:

```js
const { run, wait } = {
	run: (args) => tools.pedroklein__plan__plan__run(args),
	wait: (args) => tools.pedroklein__plan__plan__wait(args),
};

await Promise.all(files.map((file) => run({ step: "port", part: file, task: `Port ${file} to the new API` })));

let answer = await wait({ step: "review", show: "All files are ported and their tests pass." });

while (!answer.go) {
	await run({ step: "port", part: "your note", task: `Change this: ${answer.said}` });
	answer = await wait({ step: "review", show: "Changed as you asked." });
}
```

A script survives a restart of Pi Roam: it waits for the subagents it had already started, and for your answer.

The session's main conversation has the open steps in its prompt, so a plan survives a long conversation and a restart. A
step can't start before the steps it comes after, and there is no "finish": a plan ends with its last open step.

## Limits

- Closing a step that someone else was asked for leaves the question in their Inbox. Their answer still reaches the
  agent.
- The line follows one plan, the newest of the session.
- A plan that changed its title or was reopened shows as it is now in older cards too.
- While a script runs, the agent reads your messages only once it ends. A note on a step reaches the subagents that start
  on it later. To change course at once, press **Stop**.
- After its worker crashed, a script goes on once somebody opens the session.
- Subagents at work side by side share the folder unless the script gives each its own.
- A saved template keeps no subagents: the agent does its steps itself. A template can't be edited, only saved again from
  a plan of the same name, and its steps don't branch.
- When a subagent of a template fails, the agent gets its task back to try again. The template doesn't start over.
- No phases, time estimates or reordering by drag.

It takes the ideas of the pi CLI extensions
[pi-task](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-task) and
[pi-focus](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-focus) and builds them from Pi Roam's
things, places and Inbox.
