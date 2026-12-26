# Plan

Agents keep a plan of the steps to a goal, and I can watch it, change it and do my part. It takes the ideas of the pi
CLI extensions [pi-task](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-task) and
[pi-focus](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-focus) and builds them from Pi Roam's
things, places and Inbox.

## Use it

A plan is a thing in the session whose agent made it. It goes where the session goes, and there is no plan per folder.

- **The line** under the message box says where the plan stands: what the agent does now and what is next, that it is
  stuck, that only my step is left, or that it finished. When the agent stopped before the end, **Continue** sends it on.
- **The plan** opens beside the chat from that line. A step opens to what counts as done, what it leads to and what came
  out, with a note to the agent, which reads it at its next step. The menus mark a step done, skip it, put it back, or
  end the plan. I can add steps, for the agent or for a person.
- **My steps** arrive in the Inbox once the steps before them are done, with an answer to give back or **I can't do
  this**. The agent carries on with the rest meanwhile. "Done" in the plan does the same.
- **The conversation** keeps what happened: a card when the plan is made, changes course (with the reason) and finishes
  (with every result), and a quiet line for each step.

## With several people

A step is for the agent, for anyone here, or for one person. Anyone's step is asked of everyone who may send messages in
the session, and the first answer counts. A named person's step is asked of them alone; the others see **Waiting for
Ben**. Notes, answers and finished steps carry the name of who wrote or did them, for the agent too.

A step I give to someone shows in their plan at once. Their Inbox asks for it once the agent next updates the plan.

## A plan for several sessions

Work larger than a session gets a plan in a place above, such as a workstream. It shows in the sidebar there. Each free
step has **Start a session**, whose agent takes the step and keeps its own plan for it, so the shared one shows who works
on what and how far they are. A step belongs to one session at a time.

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
	title: "Port the page tests",
	steps: [
		{ id: "port", title: "Port the tests", doneWhen: "All 14 pass" },
		{ id: "version", title: "Check the Roam version on your Mac", yours: true },
		{ id: "keys", title: "Create the API keys", who: "Ben" },
		{ id: "open", title: "Open the pull request", after: ["port", "version"] },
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
