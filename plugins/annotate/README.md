# Annotate

Notes on a conversation, sent together. Select a passage of any message in a session (an agent's answer, my own
message or someone else's), say what I want done with it, and keep reading. My notes wait in the message box and go
out with my next message.

## Use it

1. Select words in a message. A small bar opens above them; the selection stays, so Cmd/Ctrl+C still copies.
2. Pick what the note asks for: **Comment**, **Replace**, **Remove** or **Question**, and write it. Remove needs no
   text. **Cmd/Ctrl+Enter** or a click away keeps the note, **Escape** or Cancel drops what I typed.
3. The passage stays highlighted in its kind's colour (Remove is struck through) and the note waits in the message box
   as a chip. Click the highlight or the chip, or open the **Notes** button under the message box, to edit a note; the
   chip's × deletes it.
4. Send. Whatever I typed goes with the notes.

## Pinpoint: notes on whole blocks

Pinpoint picks a whole block (a paragraph, list item, heading, quote, code block or table cell of an answer, a
paragraph of a message) without a drag:

- **Hold Cmd+Shift** (Ctrl+Shift off a Mac): the block under the pointer is framed; click it to note it. Pinpoint ends
  when I let go, or at any other key, so shortcuts such as Cmd+Shift+P still work.
- **The Pinpoint button** (stacked blocks, next to Notes) keeps it on. Then **j**/**k** (or the arrows) move from block
  to block, **Enter** notes the framed one, **Escape** or the button again ends it.

A code block is sent as code inside the quote.

Notes live in the conversation's draft: they survive a reload on this device and are gone once sent.

## What the agent gets

Each note is a quote of the passage and one labelled line. A passage that isn't the agent's own says who wrote it.
Words the message says more than once come with their sentence (a table cell with its row), the noted ones in brackets.

```markdown
> Week two: everyone else, in batches of [50 teams]

Replace [50 teams] with: 10 teams

> daily sign-ins

Remove this.

> Keep the old API for now.
> — Anna

Question: for how long?
```

No ids or offsets are sent.

## Limits

- Only messages: tool calls, their output and thinking can't be annotated.
- On a phone, dragging a selection is up to the browser; Pinpoint's tap on a block is the reliable way there.
- Highlights need the browser's CSS Custom Highlight API; without it notes still work, unpainted.
- A note's highlight comes back only while its message is loaded in the transcript.
