# Findings

A review finds nine things. Three matter. Findings shows what each one costs to fix, lets you choose, and remembers what
you left.

![A review in the chat, and its findings beside it: three to fix, four to leave](images/findings.webp)

## When it helps

- **Reviews that find too much.** Agents tend to fix every edge case they can think of. Each fix adds code, and the next
  review finds edge cases in that code.
- **The same finding in every review.** Leave it once, and the next review in this repo knows.
- **Fixes that grow.** A fix said 20 lines and took 64. You see both numbers, and can ask for a smaller one.
- **Code that could go.** The same list works for what to remove.
- **Pull requests.** Say what matters on someone else's, as comments you read first. Go through what others said on yours.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/findings`.

## Review something

Ask for a review in your own words, or type `/` in an empty message box and pick a ready-made request:

| Request | What it asks for |
| --- | --- |
| `review` | a review of what changed here |
| `review-pr` | a review of a pull request, by its number |
| `pr-comments` | the comments on your own pull request, one by one |
| `review-big` | several reviewers that follow a plan, best with [Plan](../plan/README.md) |
| `second-look` | one more look at the fixes, for what is new |
| `simplify` | code that can go |

A pick writes the request in the message box. Change it if you like, then send it.

![The requests behind the slash](images/commands.webp)

## Choose what to fix

The chat keeps a short card with what is worth fixing. **Fix 3** there is all you need when you agree. **See all** opens
the list beside the chat, in two parts:

- **Somebody will hit these.** The agent says who, and what breaks for them. These are set to **Fix**.
- **Real, but not worth the code.** The agent says why. These are set to **Leave**.

Change any of them. The bottom says how many lines your choice adds, and how many it would be to fix everything. Only a
person can choose. A finding about security, lost data or something that can't be undone waits for your choice.

A finding opens to where it is, how the agent saw it happen, and how far a fix can go. When the agent only read the
code, the list calls the finding a guess. When you leave a finding, you can say why.

![One finding: who hits it, a failing test, and two ways to fix it](images/one.webp)

A review that waits for you is also in your **Inbox**, with the same choices. You don't have to open the session. The row
goes away once somebody chose.

![A review in the Inbox: three to fix, six it would leave](images/inbox.webp)

## On someone else's pull request

Ask for a review of a pull request by its number. Each finding then has **Comment** and **Leave** in place of Fix, with the
text of the comment below it. Change it as you like. Nothing is on GitHub until you press **Post**. All comments go out as
one review, as you. **Approve too** approves with it.

![Five findings on a colleague's pull request, two of them with a comment to post](images/pull-request.webp)

A comment goes on its line. GitHub only takes one on a line that the pull request shows, so any other goes into the text
of the review, with the file and the line.

## The comments on yours

Ask Pi to go through the comments on your pull request. It reads those that aren't resolved and that you didn't answer
last, and says for each one if it is right, and what it would take. You choose **Fix**, **Reply** or **Leave**. A reply is
yours to change, and it goes out once the agent has pushed the fixes. **Send now** doesn't wait for that.

![Four comments: two to fix, one with a reply, one to leave](images/comments.webp)

## After the fixes

Each fix shows the lines it took beside the lines the agent had said. When one grew far past that, **Ask for a smaller
one**. **Look once more** checks the fixes for what is new. When nothing new is worth its code, the list says so.

![The second look: three fixes with their lines, and the advice to stop](images/second-look.webp)

## Find code that can go

`simplify` gives the same list with **Remove** and **Keep**, and the lines you get rid of.

![Three things that can go, 99 lines less](images/simplify.webp)

## What is remembered for a repo

**Remembered for this repo** opens a page with:

- **Who uses this, and how.** Every review reads it before it says who hits a finding. Two sentences change a lot: "Me,
  on two computers" makes most findings about many people at once go away.
- **Left on purpose.** What you left, with the reason. **Bring back** forgets one. When the file of a finding changes,
  a review may bring it up again.
- **How it works here.** Three rules, all on at first: show a finding happening before a fix, hold extra fixes, and
  always ask about security and lost data.

![The page of a repo: who uses it, what was left on purpose, and the rules](images/repo.webp)

A repo is known by its `origin` address, so its worktrees and clones on one Pi share the page. A folder without one is known by its name.

## On a phone

<img src="./images/phone.webp" alt="The findings on a phone" width="300">

## What the agent gets

Four tools, in every conversation of a session, subagents too:

| Tool | What it does |
| --- | --- |
| `pedroklein__findings__review__start` | starts a review and answers who uses the repo, what was left there, and its rules |
| `pedroklein__findings__review__report` | says what was found, in one call or several |
| `pedroklein__findings__review__fixed` | says that a chosen fix is in, and the lines it took |
| `pedroklein__findings__review__read` | reads a review: the findings, what people chose, and what the fixes took |

```js
const { review, usedBy, left } = await tools.pedroklein__findings__review__start({ title: "Last commit" });

await tools.pedroklein__findings__review__report({
	review,
	findings: [
		{
			id: "pay-twice",
			title: "Pressing Pay twice charges twice",
			who: "Anyone on a slow phone",
			breaks: "The card is charged once for each press",
			file: "src/checkout.ts",
			line: 88,
			proof: "expected 1 charge, got 2",
			fixes: [{ title: "Turn the button off while it pays", lines: 15 }],
		},
		{
			id: "clock-change",
			title: "A sale ends an hour late when the clocks change",
			breaks: "The old price returns late",
			leave: "It happens on two nights a year",
			fixes: [{ title: "Keep the time zone", lines: 60 }],
		},
	],
});
```

The tool refuses `fixed` for a finding that nobody chose to fix. The fixes still to do stand in the prompt, so they
survive a long conversation and a restart.

## Limits

- Pull requests need [gh](https://cli.github.com), signed in, where the session works and on the device Pi runs on. Only
  the owner of that Pi can post, as the account that `gh` uses.
- A session in a sandbox without `gh` can't read a pull request.
- GitHub doesn't say if a comment below a pull request was dealt with, so one you solved may come up again.
- It doesn't resolve threads on GitHub.
- The lines of a fix are the agent's word, before and after. Nothing counts them.
- Nothing stops an agent from changing code without a finding. It is told not to.
- The requests behind `/` only write in the message box. Pi Roam lets a plugin do no more there.
- The line and the tools follow the newest review of the session.
- A finding is known by the id the agent gave it. Another agent may give the same one a new id, and it then comes up
  once more.
- It says "nobody is likely to hit them" on the agent's word. Read a finding before you leave it.
