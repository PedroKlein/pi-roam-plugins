# Ask

Agents ask with a form and keep working until you answer. You pick an option, add a note, or hand the choice back. If
you don't know enough to choose, have it explained in private first, or see it drawn.

![An agent asks three questions in one form and writes the tests meanwhile](images/form.webp)

## When it helps

- **A choice with consequences.** "Postgres or Redis?" comes with a line on each option and the agent's own
  recommendation, not as a paragraph you have to take apart.
- **Several decisions at once.** Three questions in one form instead of three rounds of chat.
- **You are away from the desk.** The form waits in the Inbox, also on a phone. The agent goes on with what doesn't
  depend on it.
- **You don't know the subject.** **Explain** tells you what an option means without filling the conversation.
- **A design to decide on.** How to organise the code, how the parts connect, what a screen shows: each option comes with
  a picture.
- **A decision for the team.** The form can be a vote.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/ask`.

## Answer a form

The form shows in the conversation, and in the Inbox like any other request.

- A question takes one option, several, or a text. Options carry a description, and the agent marks what it recommends.
- **Something else…** takes an answer of your own. A picked option takes a note.
- Several questions come one at a time, under steps that show each answer. You can skip some.
- What you filled in stays while you look around in Pi. Reloading the page clears it.
- **Let the agent decide** hands the choice back: the agent goes on with what it recommended.
- A button under the message box leads back to questions that scrolled out of sight.

![A question that takes several answers and one of your own](images/several.webp)

Nothing waits for you. The agent goes on with work that doesn't depend on the answer, or ends its turn, and the form can
say what it does meanwhile. Your answers arrive as a message in the conversation that asked (a subagent's too): between
two steps when the agent is busy, else they start its next turn. They also arrive after a restart. The message box stays
free, so you can just write instead.

![The answers in the conversation, and the agent going on with them](images/answered.webp)

## See what an option looks like

An option can have a picture. **Details** opens it beside the chat, so you still see the question and can go on writing.

![Two ways to organise the code: the files of one of them beside the question](images/files.webp)

There are three kinds, and Ask draws them itself:

- **Files**: folders you can close, a few words on what goes where, and what is new, moved, changed or removed. **Only
  what changes** hides the rest.
- **Diagrams**: how the parts connect.
- **Sketches of a screen**: boxes and words, no colours. For more than that, ask for a mockup with
  [Mockups](../mockups/README.md).

![A sketch of a screen beside the question](images/wireframe.webp)

**Compare** shows all options at once, next to each other when the tab is wide enough. **Pick this** picks the option in
the form too, and the details follow the question you are at. Your answer goes out with the form's button, as always.

![Two diagrams to compare](images/compare.webp)

To have an option changed, write it in the line under the picture. It goes to the chat as a message that names the option,
and the agent asks again with the change. The new form starts empty.

In the Inbox and on a phone there is no room beside the chat, so the details open over it.

<img src="./images/files-phone.webp" alt="The files of an option on a phone" width="300">

## Have it explained

**Explain**, on a question or an option, asks the session's model, with what was said so far as background. It opens in
the same tab as the pictures, so the form stays as it is however long you talk, and takes follow-ups, some ready-made.
Each option has its own explanation there, and you can pick it on the spot. With pictures, **Picture** and **Explain**
switch between the two.

![Redis explained beside the chat, for your eyes only](images/explain.webp)

It is private: nothing of it enters the conversation. Mind which line you write in, though. The one under an explanation
stays private, the one under a picture goes to the chat.

Each explanation and each follow-up is a request to the model, and its cost counts to the session. Going to another
option's tab asks for that one too. Opening one again costs nothing until the page reloads. When you go on to the next
question, the tab goes along and waits for a press before it explains anything. You need the right to send messages in
the session.

## With several people

Everyone who may send messages in the session is asked, unless the agent names the people it asks. The answer carries
the name of whoever gave it, in the conversation and for the agent. By default the first answer settles the form. The
agent can make it a vote instead, by itself or because you ask for one:

- **majority** ends once more than half of the people asked agree on every question, or everyone answered.
- **everyone** ends once everyone answered.

![A vote that waits for the second of two people](images/vote.webp)

**Skip my vote** counts as answered. You see the others' votes once you have voted, and can change yours until the vote
ends. The option with the most votes wins. In a tie the agent gets all the votes and decides. Written answers count
together only when their words are the same, so a vote on a question without options usually waits for everyone. A vote
that expires counts the answers it has.

## On a phone

<img src="./images/phone.webp" alt="The form on a phone" width="300">

## Settings

Each place has a switch for it in Settings, under Agent tools: **Ask**.

## What the agent gets

One tool, `pedroklein__ask__tools__ask`, which answers with a receipt at once. A form has up to 10 questions, and a
question up to 12 options:

```js
await tools.pedroklein__ask__tools__ask({
	questions: [
		{
			label: "Store",
			prompt: "Where should login sessions live?",
			type: "single", // or "multi", "text"
			context: "Sign-in needs a place to keep who is logged in.",
			options: [
				{ label: "Postgres", description: "One more table, no new service.", recommended: true },
				{ label: "Redis", description: "Faster, one more service to run." },
			],
		},
	],
	meanwhile: "I write the tests",
	decide: "first", // or "majority", "everyone"
	// why: the reason, when the questions don't show it
	// to: the people to ask, by id. Without it, everyone who may answer
});
```

An option takes a `picture` of one kind:

```js
{
	files: [
		{ path: "shop/checkout/", change: "new", note: "Everything about paying" },
		{ path: "shop/checkout/prices.ts", change: "moved" }, // or "new", "changed", "removed"
		{ path: "shop/server.ts" },
	],
}

{ diagram: "flowchart LR\n  Browser --> Shop --> Postgres" } // Mermaid

{
	wireframe: {
		rows: ["bar bar bar", "side list list"], // as in CSS grid-template-areas
		parts: { bar: "Team app", side: "Projects\nBilling", list: "Sessions\nSign-in page\n[New session]" },
		phone: false,
	},
}
```

A picture that can't be drawn (a part that is no rectangle, a file listed twice) is refused, with what is wrong. A mistake
in Mermaid isn't noticed: the form then shows the source.

And later, as a message:

```text
Answers to your questions from Ana:
- Store: Postgres
    → on "Postgres": "same database as users"
- Checks: (skipped: use your best judgment)
```

Or after a vote:

```text
The vote on your questions:
- Store: Postgres won. Votes: Postgres (Ana, Ben); Redis (Vic)
```

An agent that no longer needs an answer closes the form with `pi__things__workspace__withdraw({ request })`.

## Next to Pi Roam's own ask

Pi Roam has `pi__things__workspace__ask`: one question, one plain choice or a text. It stays installed. This plugin's
line in the prompt tells agents to use the form instead, which is an instruction, not a guarantee.

## Limits

- While a vote is open, the form tells how many have answered, not who is missing.
- This is the Pi Roam version of the pi CLI extension
  [pi-ask](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-ask). Its `/answer` (turn the agent's last
  message into a form) isn't here. Ask the agent to put its question in a form.
