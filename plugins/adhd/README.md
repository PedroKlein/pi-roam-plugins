# ADHD

Follow a stray thought without losing the session. Write it down with one shortcut, ask about it in a side chat, or keep
it for later. What you keep is on one Desk, and the agent sees none of it until you send it. When several sessions pull
at you, focus on one and park the others.

![Two questions in a side chat while the agent in the main chat runs its tests](images/side.webp)

## When it helps

| When | What to use | Where it is |
| --- | --- | --- |
| A thought comes at the wrong moment | [Write it down](#write-it-down) | ⌘⇧K, or Ctrl+Alt+K |
| You want to see what you kept | [The Desk](#the-desk) | **Desk** in the sidebar |
| You know your next message and the agent still works | [Keep it for later](#keep-it-for-later-in-a-session) | **Later**, beside Send |
| You have a question, not a new task for the agent | [Ask on the side](#ask-on-the-side) | ⌘J, or Ctrl+J |
| Several sessions pull at you | [Focus on one thing](#focus-on-one-thing) | **Focus** in the sidebar |
| You come back to a session after a while | [Where was I?](#where-was-i) | Above the message box, by itself |

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/adhd`.

## Write it down

**⌘⇧K** (Ctrl+Alt+K elsewhere) opens a paper over whatever you are looking at. Type, press Enter, and you are back.

![A yellow paper over the session with a thought on it](images/capture.webp)

Your words are kept first, as you wrote them. Then the model of the session you are in finds their place, and a line says
for a few seconds where they went, with **Change** and **Undo**.

| You write                                        | It goes to                                   |
| ------------------------------------------------ | -------------------------------------------- |
| monday: ask Rui who owns the staging db          | Todo, and it comes back on Monday            |
| renew the certificate                            | Todo                                         |
| also check the login flow on staging             | Your next messages in this session, not sent |
| the VPN needs the token first, then the password | Remember                                     |
| hmm bananas?                                     | Not sorted, so the Desk asks you             |

![The line that says it was kept for Tuesday](images/told.webp)

## The Desk

**Desk** under Search in the sidebar opens everything you kept, over whatever you are looking at. ⌘K has it as **Open the
Desk**, and **Write anything** there sorts the same way.

![The Desk with a todo as Now, the next ones, those coming back, and notes to remember](images/desk.webp)

- **Now** is the one thing you are doing, and it stays in sight in the sidebar, with its first open step.
- A todo's ⋯ has **Make it Now**, **Add steps** to break it up, and **Bring it back** to put it out of sight until a
  morning you choose.
- **Remember** is for what has nothing to do in it.
- **Waiting in sessions** counts the messages and notes you kept in each session and says what Pi does there.
- **Start a session with it** starts in the place of the session it came from, or in Global.
- What you finish stays under **Done this week** for seven days.

![A todo with small steps](images/steps.webp)

## Keep it for later in a session

- **Later**, beside Send, keeps what you wrote as a message for later. It waits above the message box, and the agent
  doesn't see it.
- **When the agent is done**, the first one comes up with **Send** and **Not yet**. Nothing is sent by itself.
- **The arrow** at the right makes them one line until you open it again.

![Two messages for later and a sticky note above the message box](images/later.webp)

![The agent is done and the first message is offered](images/done.webp)

![The same, minimized to one line](images/line.webp)

**All** opens the Notes tab with every message in order, and the notes only for you. From ⋯ you start a session with
one, turn a message into a note for yourself or back, move it to Todo or Remember, or remove it.

![The Notes tab beside the chat](images/notes.webp)

## Ask on the side

Ask why it took Postgres and not Redis, or what it is doing. The agent in the main chat sees none of it and goes on.

- **⌘J** (Ctrl+J elsewhere) opens the side chat. ⌘K has it as **Ask on the side**.
- **Select text** in the chat and press **Ask on the side** to ask about that passage.
- **Side chat** in the + beside the tabs opens it too, which is the way on a phone.

![Text selected in an answer, with the button to ask about it](images/select.webp)

**This chat** gives it what was said in the session so far. Before each question it also gets what happened there since
the last one and what the agent does at that moment, and a line says up to when it knows. **Nothing** starts it blank,
which is cheaper, and it stays without all of that.

![A new side chat with the selected text quoted](images/new.webp)

A side chat reads, lists and searches files where the session works. It has no other tools, so it changes nothing and
runs no commands.

### Use an answer

- **Use in chat** puts the answer in the main chat's message box as a quote. Nothing is sent until you send it.
- **Keep** keeps the answer as a note for you.
- **Sum up this side chat** writes a short summary of all of it, without what the agent already knows. **In chat** puts
  it in the main chat's message box, **As note** in a note.
- **Start a session** writes a brief from the side chat for a new session in the same place. Change it, then start.

![An answer quoted in the main chat's message](images/use.webp)

![The brief for a new session](images/session.webp)

### Several side chats

With the tab closed, a line under the message box leads back to it, and a dot says there is a new answer. With several
side chats the line opens a list, where you can also remove one.

![The list of side chats above the message box](images/list.webp)

## Focus on one thing

**Focus** under Desk in the sidebar asks what you want done and where you work on it. Tick your sessions, or a new one in
a place, which opens with your goal in the message box. Add small steps if you like, choose how long, and press
**Start**. **Focus on this** in a session's ⋯ starts with that session.

![The start of a focus: the goal with small steps, and the three sessions that get parked](images/focus-start.webp)

Your goal is **Now** on the Desk, and if something is Now already, it is filled in as the goal. A focus holds up to three
sessions. **Up to 3** beside the question changes that, from one to six, and Pi remembers it.

The other sessions you are busy with get parked. Pi writes a note for each, saying what you wanted and where it stands,
and you can add a word for yourself. Their agents keep working. The × on a note leaves that session out.

Pi parks up to 12 sessions: those that ask you something, failed, work, have an answer you haven't read, or were used in
the last day. One you never opened counts only if something happened there in the last two hours. **Park more** lists the
others and why each stayed out.

![A focus: the goal in place of the sidebar, and a stack of parked sessions](images/focus.webp)

- **The goal takes the place of the sidebar**, with its steps, the time left and the parked sessions. ⌘K still opens
  everything.
- **The sessions of the focus are on the paper**, with what Pi does in each. A dot marks one that needs you. **Add a
  session** brings in another, or makes a new one.
- **The pause button** stops the clock until you press it again.
- **While Pi works**, a line above the message box offers to read what changed or ask on the side.
- **Rest until Pi is done** shows a calm page and plays a sound once Pi is done or needs you. What you write there goes to
  the Desk.
- **It gets quiet.** [Away](../away/README.md) alerts only for the sessions in focus, and [Pets](../pets/README.md) stay
  away.
- **When the time is up**, Away and Pets are back, and nothing closes by itself. Take **10 more minutes**, or end it.
- **It is done** finishes the goal on the Desk. **Stop** ends the focus and leaves the goal there.

![Rest: Pi runs a command, and a paper for what is on your mind](images/focus-rest.webp)

![Two sessions in one focus on the paper, and a button to add a third](images/focus-several.webp)

Nothing is locked. When you open a session that is not in the focus, a line says so, with **Back to focus** and **I need
this one too**. If the focus is full, **Swap with…** takes it in for one of the others, which gets parked with a note.

### Pomodoro

Pick **Pomodoro** as the time to work in rounds of 25 minutes with breaks of 5, or your own minutes. After four rounds
the break is 15 minutes, or yours if it is longer.

![A round is over: a line above the message box offers the break](images/focus-round.webp)

When a round is over, a sound plays and a line offers the break. Take it, or work 5 minutes more. During a break Away
stays silent, also for the sessions in focus. The next round starts when you press **Start round 2**, not before.

![After a break: what comes next, and Start round 2](images/focus-ready.webp)

The buttons beside the rounds pause the clock, or take the break right now. In a break, one starts the next round early.
**⋯** gives 5 more minutes, starts the round again, or changes the minutes from the next round on.

![The buttons of a round, and what ⋯ offers](images/focus-more.webp)

### The parked sessions

The stack opens the notes of all parked sessions. Answer a question right there, or press **Switch to this** to start a
focus on that one and park what you do now.

![Three parked sessions with a note each](images/focus-parked.webp)

When you end a focus, the parked sessions come back one at a time, the ones that ask first. **Skip** goes to the next one
and leaves the note. **Not now** keeps them all: a line in the sidebar says how many are parked, and each shows its note
when you open it. **Remove note** and **Remove all** throw notes away, and the sessions stay as they are.

![Pick up where you were: the note of one session beside its question](images/focus-pick-up.webp)

## Where was I?

Come back to a session after more than an hour in which something happened there, and a card above the message box says
what you wanted, what happened since, and what waits for you. It goes when you close it or go on.

**Go to the question** scrolls to the last answer. **Next** puts the first message you kept for later in the message box,
without sending it.

![The card above the message box, after three hours away](images/where.webp)

## On a phone

The shortcuts need a keyboard. Write things down in the box on the Desk, and open a side chat or your notes with the +
beside the tabs. In a focus, the goal with its next step and the time left is above the chat.

<img src="./images/desk-phone.webp" alt="The Desk on a phone" width="240"> <img src="./images/phone.webp" alt="A side chat on a phone" width="240"> <img src="./images/focus-phone.webp" alt="A focus on a phone" width="240">

## Limits

Side chats, what you keep and your focus are yours: other people in the session don't see them in theirs. For a side chat
you need to be allowed to write in the session.

**Writing down and the Desk**

- The shortcut works inside Pi Roam only, not in other apps.
- Finding a place takes a small model request with the end of the session's chat, about 3,000 characters. Outside a
  session no model can be asked, so your words wait on the Desk as not sorted.
- A Desk holds 500 open things. They don't sync with other apps.
- When a session is deleted, what you kept in it stays on the Desk to sort.
- Where was I? is one model request for each return. When you left is kept per browser, and so is whether the messages
  for later are minimized.

**Side chats**

- A side chat always uses the main chat's model.
- It knows the main chat from a digest: the newest 100,000 characters, with long tool output cut. Each side chat sends it
  anew, so the first question doesn't profit from the main chat's prompt cache.
- A summary is a model request of its own over the whole side chat.
- What side chats cost isn't in the session's figures: Pi counts only the main chat and its subagents there.

**Focus**

- You have one focus at a time, and at most 50 parked sessions.
- Without an end, or while it is paused, a focus keeps Away and Pets quiet for 8 hours after its start. Then it counts as
  forgotten.
- Each note is one small request to the model of that session, with the start of its chat and about its last 20,000
  characters, and a second one if the first fails or takes over 30 seconds. Without a model, or when the session doesn't
  answer within 20 seconds, the note only says whether it asks, works or is finished, and offers another try.
- The sounds need an open Pi page that you have clicked at least once. In a tab in the background, the one for a round can
  come up to a minute late. Away's alerts reach you when the page is closed.
