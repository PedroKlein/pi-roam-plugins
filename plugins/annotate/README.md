# Annotate

Mark up an agent's answer like a document. Select a passage, say what you want done with it, and keep reading. Your
notes wait in the message box and go out together with your next message.

![Four notes on a plan: replace, comment, question and remove, waiting in the message box](images/notes.webp)

## When it helps

- **Reviewing a plan.** "Not 50 teams, 10. Not before March. 2% of what?" goes back as three notes, each on its passage,
  and you don't have to describe which sentence you mean.
- **Editing a text.** Replace and remove words in a draft the agent wrote.
- **A long answer.** Note things as you read instead of keeping them in your head until the end.
- **Working with others.** Note a passage of someone else's message. The agent is told who wrote it.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/annotate`.

## Write a note

1. Select words in a message. A small bar opens above them. The selection stays, so Cmd/Ctrl+C still copies.

   ![The bar over a selection: Comment, Replace, Remove, Question](images/select.webp)

2. Pick what the note asks for: **Comment**, **Replace**, **Remove** or **Question**, and write it. Remove needs no
   text. **Save**, **Cmd/Ctrl+Enter** or a click away keeps the note. **Cancel** or **Escape** drops what you typed.

   ![Replacing the passage with other words](images/write.webp)

3. The passage stays highlighted in its kind's colour (Remove is struck through) and the note waits in the message box
   as a chip. Click the highlight or the chip to edit the note. The chip's × deletes it. The speech bubble under the
   message box counts your notes and lists them.
4. Send. Whatever you typed goes with the notes.

   ![The notes as one message, and the agent's answer to them](images/sent.webp)

Notes are part of the draft in the message box: they survive a reload on this device and are gone once sent.

## Pinpoint: notes on whole blocks

Pinpoint picks a whole block (a paragraph, list item, heading, quote, code block or table cell of an answer, a
paragraph of a message) without a drag:

- **Hold Cmd+Shift** (Ctrl+Shift off a Mac): the block under the pointer is framed; click it to note it. Pinpoint ends
  when you let go, or at any other key, so shortcuts such as Cmd+Shift+P still work.
- **The Pinpoint button** (stacked blocks, left of the speech bubble) keeps it on. Then **j**/**k** (or the arrows) move
  from block to block, **Enter** notes the framed one, **Escape** or the button again ends it.

![Pinpoint frames the list item under the pointer](images/pinpoint.webp)

A code block is sent as code inside the quote.

On a phone, turn Pinpoint on and tap a block:

<img src="./images/phone.webp" alt="A note on a list item, on a phone" width="300">

## What the agent gets

Each note is a quote of the passage and one labelled line. A passage that isn't the agent's own says who wrote it.
Words the message says more than once come with their sentence (a table cell with its row), the noted ones in brackets.

```markdown
> Week two: everyone else, in batches of [50 teams].

Replace [50 teams] with: 10 teams

> daily sign-ins

Remove this.

> Keep the old API for now.
> — Ben

Question: for how long?
```

## Limits

- Only messages: tool calls, their output and thinking can't be annotated. A passage lies within one message.
- On a phone, dragging a selection is up to the browser. Pinpoint's tap on a block is the reliable way there.
- Highlights need a browser with the CSS Custom Highlight API. Without it notes still work, but nothing is highlighted.
- A note's highlight shows only while its message is loaded in the chat.
