# ADHD

Follow a stray thought without losing the session. Ask about it in a side chat, a tab beside the chat, while the agent
works. The agent never sees the question or the answer.

![Two questions in a side chat while the agent in the main chat runs its tests](images/side.webp)

## When it helps

- **Understanding without interrupting.** "Why Postgres and not Redis?" is a question for you, not a new task for the
  agent.
- **Checking on long work.** Ask what the agent is doing and what to check before it finishes.
- **A small question in between.** Start with nothing and ask something that has little to do with the session.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/adhd`.

## Ask on the side

- **⌘J** (Ctrl+J elsewhere) opens the side chat, also while the agent works. ⌘K has it as **Ask on the side**.
- **Select text** in an answer and press **Ask on the side** to ask about that passage.
- **The + beside the tabs** has it too, which is the way on a phone.

![Text selected in an answer, with the button to ask about it](images/select.webp)

A new side chat offers three questions to start with. **This chat** gives it what was said in the session so far,
**Nothing** starts it blank.

![A new side chat with the selected text quoted](images/new.webp)

Before each question the side chat gets what happened in the main chat since the last one, and what the agent does at
that moment. A line says up to when it knows.

## Use an answer

- **Use in chat** puts the answer in the main chat's message box as a quote. Nothing is sent until you send it.
- **Summary in chat** does the same with a short summary of the whole side chat, without what the agent already knows.
- **Start a session** writes a brief from the side chat for a new session in the same place. Change it, then start.

![An answer quoted in the main chat's message](images/use.webp)

![A summary of the side chat in the main chat's message](images/summary.webp)

![The brief for a new session](images/session.webp)

## Several side chats

With the tab closed, a line under the message box leads back to it, and a dot says there is a new answer. With several
side chats the line opens a list, where you can also remove one.

![The list of side chats above the message box](images/list.webp)

![A side chat on a phone](images/phone.webp)

## What it can do

It reads, lists and searches files where the session works. It has no other tools, so it changes nothing and runs no
commands.

Side chats are yours: other people in the session don't see them in their own list. You need to be allowed to write in
the session.

## Limits

- It uses the main chat's model. Pi loads only the models a session's own conversations chose.
- It knows the main chat from a digest: the newest 100,000 characters, with
  long tool output cut. It can read the files itself.
- The digest is sent anew for each side chat, so the first question doesn't profit from the main chat's prompt cache.
- A summary is a model request of its own over the whole side chat.
- What side chats cost isn't in the session's figures: Pi counts only the main chat and its subagents there.
