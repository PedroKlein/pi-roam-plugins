# Annotate

Notes on a conversation, sent together. Select a passage of any message in a session (an agent's answer, my own
message or someone else's), say what I want done with it, and keep reading. My notes wait in the message box and go
out with my next message.

## Use it

1. Select words in a message. The note editor opens under them.
2. Pick what the note asks for: **Comment**, **Replace**, **Remove** or **Question**, and write it. Remove needs no
   text. **Cmd/Ctrl+Enter** saves, **Escape** cancels.
3. The passage stays highlighted and the note waits in the message box as a chip. Select the same passage again, or
   open the **Notes** button under the message box, to edit or delete a note.
4. Send. Whatever I typed goes with the notes.

Notes live in the conversation's draft: they survive a reload on this device and are gone once sent.

## What the agent gets

Each note is a quote of the passage and one labelled line. A passage that isn't the agent's own says who wrote it.

```markdown
> 50 teams

**Replace with:** 10 teams

> daily sign-ins

**Remove this.**

> Keep the old API for now.
> — Anna

**Question:** for how long?
```

No ids or offsets are sent.

## Limits

- Only messages: tool calls, their output and thinking can't be annotated.
- Highlights need the browser's CSS Custom Highlight API; without it notes still work, unpainted.
- A note's highlight comes back only while its message is loaded in the transcript.
