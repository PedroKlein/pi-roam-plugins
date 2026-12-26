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

A plan is a thing in the session whose agent made it. It goes where the session goes, and there is no plan per folder.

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

Your steps arrive in the Inbox once the steps before them are done, with an answer to give back or **I can't do this**.
The agent carries on with the rest meanwhile. **Done** in the plan does the same.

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

## On a phone

<img src="./images/phone.webp" alt="The plan on a phone" width="300">

## What the agent gets

Four tools, in every conversation of the session, subagents too:

| Tool | What it does |
| --- | --- |
| `pedroklein__plan__plan__make` | makes a plan here, or in the place given as `workspace` |
| `pedroklein__plan__plan__step` | says where a step stands: `doing`, `stuck`, `done`, `skipped`, with a note |
| `pedroklein__plan__plan__change` | adds, edits and skips steps, with the reason |
| `pedroklein__plan__plan__read` | reads a plan in full |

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

Its main conversation also has the open steps in its prompt, so a plan survives a long conversation and a restart. A
step can't start before the steps it comes after, and there is no "finish": a plan ends with its last open step.

## Limits

- Closing a step that someone else was asked for leaves the question in their Inbox. Their answer still reaches the
  agent.
- The line follows one plan, the newest of the session.
- A plan that changed its title or was reopened shows as it is now in older cards too.
- No phases, time estimates or reordering by drag.

It takes the ideas of the pi CLI extensions
[pi-task](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-task) and
[pi-focus](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-focus) and builds them from Pi Roam's
things, places and Inbox.
