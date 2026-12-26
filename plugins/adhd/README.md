# ADHD

Follow a stray thought without losing the session. Ask about it in a side chat beside the chat, keep it
for later in the session, or put it on a todo list across sessions. The agent sees none of it.

![Two questions in a side chat while the agent in the main chat runs its tests](images/side.webp)

## When it helps

- **Understanding without interrupting.** "Why Postgres and not Redis?" is a question for you, not a new task for the
  agent.
- **Checking on long work.** Ask what the agent is doing and what to check before it finishes.
- **Knowing the next step too early.** Write it down as your next message while the agent still works on this one.
- **A small question in between.** Start with nothing and ask something that has little to do with the session.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/adhd`.

## Keep it for later

- **Later**, beside Send, keeps what you wrote as a message for later. It waits above the message box, and the agent
  doesn't see it.
- **When the agent is done**, the first one comes up with **Send** and **Not yet**. Nothing is sent by itself.
- **The arrow** at the right makes them one line, which stays so in this session until you open it.

![Two messages for later and a sticky note above the message box](images/later.webp)

![The agent is done and the first message is offered](images/done.webp)

![The same, minimized to one line](images/line.webp)

**All** opens the Notes tab with every message in order, and the notes only for you. From ⋯ you start a session with
one, turn a message into a note for yourself or back, move it to the todo list, or remove it.

![The Notes tab beside the chat](images/notes.webp)

## Todo across sessions

A note belongs to its session, a todo belongs to you. **Todo** under Search in the sidebar opens the list over whatever
you are looking at, and ⌘K has it as **Open todo**.

- **Now** is the one thing you are doing. Pick it with **Make it Now** in a todo's ⋯, and there is only ever one.
- A todo remembers the session it came from and leads back there.
- **Start a session with it** starts in the place of that session, or in Global for a todo you wrote in the list.
- What you finish stays under **Done this week** for seven days.

![The todo list with one todo as Now](images/todo.webp)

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
- **Keep** keeps the answer as a note for you.
- **Sum up this side chat** writes a short summary of all of it, without what the agent already knows, and puts it in the
  main chat's message box or in a note.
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

Side chats, notes and todos are yours: other people in the session don't see them in their own list. You need to be allowed to
write in the session.

## Limits

- Notes belong to their session and are deleted with it. Todos stay.
- A todo is text: a file mentioned in a note becomes its name.
- Todos have no dates or priorities, and don't sync with other apps.
- Whether they are minimized is kept per browser.
- It uses the main chat's model. Pi loads only the models a session's own conversations chose.
- It knows the main chat from a digest: the newest 100,000 characters, with
  long tool output cut. It can read the files itself.
- The digest is sent anew for each side chat, so the first question doesn't profit from the main chat's prompt cache.
- A summary is a model request of its own over the whole side chat.
- What side chats cost isn't in the session's figures: Pi counts only the main chat and its subagents there.
