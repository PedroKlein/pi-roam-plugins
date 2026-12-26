# Ask

Agents ask with a form and keep working until you answer. The Pi Roam version of the pi CLI extension
[pi-ask](https://github.com/PedroKlein/pi-extensions/tree/main/packages/pi-ask).

## Use it

The form shows in the conversation, and in the Inbox like any other request.

- A question takes one option, several, or a text. Options carry a description, and the agent marks what it recommends.
- **Something else…** takes an answer of my own. A picked option takes a note.
- Several questions come one at a time, under steps that show each answer. I can skip some.
- **Let the agent decide** hands the choice back: the agent goes on with what it recommended.
- **Explain**, on a question or an option, asks the session's model, with what was said so far as background. It opens
  beside the options (a drawer on a phone) and takes follow-ups, some ready-made. It is private: nothing of it enters
  the conversation. It needs the right to send messages in the session, and its cost counts to the session. Opening one
  again costs nothing until the page reloads.
- A button under the composer leads back to questions that scrolled out of sight.

Nothing waits for me. The agent goes on with work that doesn't depend on the answer, or ends its turn, and the form can
say what it does meanwhile. My answers arrive as a message in the conversation that asked (a subagent's too): between
two steps when the agent is busy, else they start its next turn. They also arrive after a restart. The composer stays
free, so I can just write instead.

## With several people

Everyone who may send messages in the session is asked. The answer carries the name of whoever gave it, in the
conversation and for the agent. By default the first answer settles the form. The agent can make it a vote instead:

- **majority** ends once more than half of the people asked agree on every question, or everyone answered.
- **everyone** ends once everyone answered.

**Skip my vote** counts as answered. I see the others' votes once I have voted, and can change mine until the vote ends.
The option with the most votes wins. In a tie the agent gets all the votes and decides. A question without options has
no majority to reach, so it waits for everyone. A vote that expires counts the answers it has.

Each place has a switch for it in Settings, under Agent tools: **Ask**.

## What the agent gets

One tool, `pedroklein__ask__tools__ask`, which answers with a receipt at once:

```js
await tools.pedroklein__ask__tools__ask({
	questions: [
		{
			label: "Store",
			prompt: "Where should login sessions live?",
			type: "single", // or "multi", "text"
			options: [
				{ label: "Postgres", description: "One more table, no new service.", recommended: true },
				{ label: "Redis", description: "Faster, one more service to run." },
			],
		},
	],
	meanwhile: "I write the tests",
	decide: "first", // or "majority", "everyone"
});
```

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

- While a vote is open, the form tells how many have not answered, not who.
- pi-ask's `/answer` (turn the agent's last message into a form) isn't here. Ask the agent to put its question in a form.
