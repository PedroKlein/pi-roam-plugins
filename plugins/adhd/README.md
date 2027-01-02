# ADHD

Follow a stray thought without losing the session. Write it down with one shortcut, ask about it in a side chat, or keep
it for later. What you keep is on one Desk, and the agent sees none of it until you send it. When several sessions pull
at you, focus on one and park the others.

![Two questions in a side chat while the agent in the main chat runs its tests](images/side.webp)

## When it helps

- **Understanding without interrupting.** "Why Postgres and not Redis?" is a question for you, not a new task for the
  agent.
- **Checking on long work.** Ask what the agent is doing and what to check before it finishes.
- **Knowing the next step too early.** Write it down as your next message while the agent still works on this one.
- **Remembering something at the wrong moment.** Write it down from anywhere and go on.
- **Finishing one thing.** Park the other sessions, each with a note of what you wanted there, and pick them up later.
- **Coming back after a while.** Read where you were in three lines.
- **A small question in between.** Start with nothing and ask something that has little to do with the session.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/adhd`.

## Write it down

**⌘⇧K** (Ctrl+Alt+K elsewhere) opens a paper over whatever you are looking at. Type, press Enter, and you are back.

![A yellow paper over the session with a thought on it](images/capture.webp)

Your words are kept first, as you wrote them. Then the model of the session you are in finds their place, and a line says
where they went, with **Change** and **Undo**.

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

- **Now** is the one thing you are doing, and it stays in sight in the sidebar. Pick it with **Make it Now** in a todo's
  ⋯, and there is only ever one.
- **Add steps** in a todo's ⋯ breaks it up into small ones. Now shows the first open step.
- **Bring it back** in a todo's ⋯ puts it out of sight until a morning you choose.
- **Remember** is for what has nothing to do in it.
- **Waiting in sessions** counts the messages and notes you kept in each session and says what Pi does there.
- **Start a session with it** starts in the place of the session it came from, or in Global.
- What you finish stays under **Done this week** for seven days.

![A todo with small steps](images/steps.webp)

![The Desk on a phone](images/desk-phone.webp)

## Focus on one thing

**Focus** under Desk in the sidebar asks what you want done and where you work on it. Tick your sessions, or a new one in
a place, which opens with your goal in the message box. The session on the page is ticked already. Add small steps if you
like, pick a time, and press **Start**. **Focus on this** in a session's ⋯ starts with that session.

![The start of a focus: the goal with small steps, and the three sessions that get parked](images/focus-start.webp)

A focus holds up to three sessions. **Up to 3** beside the question changes that, from one to six, and Pi remembers it.

The other sessions you are busy with get parked. Pi writes a note for each, saying what you wanted and where it stands,
and you can add a word for yourself. Their agents keep working. The × on a note leaves that session out.

Pi parks the sessions that ask you something, work, have an answer you haven't read, or were used in the last day.
**Park more** lists the others and why each stayed out. Every note is one small request to that session's model.

![A focus: the goal in place of the sidebar, and a stack of parked sessions](images/focus.webp)

- **The goal takes the place of the sidebar**, with its steps, the time left and the parked sessions. ⌘K still opens
  everything.
- **The sessions of the focus are on the paper**, with what Pi does in each. Press one to go there. A dot marks one that
  needs you. **Add a session** brings in another, or makes a new one.
- **The pause button** stops the clock until you press it again. It stays quiet meanwhile.
- **While Pi works**, a line above the message box offers something to do for the same goal: write what comes next, read
  what changed, or ask on the side.
- **Rest until Pi is done** shows a calm page and plays a sound once Pi is done or needs you. What you write there goes to
  the Desk.
- **It gets quiet.** Away alerts only for the sessions in focus, and Pets stay away.
- **When the time is up**, nothing closes by itself. Take 10 more minutes, or stop.

![Rest: Pi runs a command, and a paper for what is on your mind](images/focus-rest.webp)

![Two sessions in one focus on the paper, and a button to add a third](images/focus-several.webp)

When you open a session that is not in the focus, a line offers to take it in. If the focus is full, **Swap with…** takes
it in for one of the others, which gets parked with a note.

### Pomodoro

Pick **Pomodoro** as the time to work in rounds of 25 minutes with breaks of 5, or your own minutes. After four rounds
the break is 15 minutes, or your own if that is longer.

![A round is over: a line above the message box offers the break](images/focus-round.webp)

When a round is over, a sound plays and a line offers the break. Take it, or work 5 minutes more. During a break Away
stays silent, also for the session in focus. The next round starts when you press **Start**, not before.

![After a break: what comes next, and Start round 2](images/focus-ready.webp)

The buttons beside the rounds pause the clock, or take the break right now. **⋯** gives the round 5 more minutes, starts it
again, or changes the minutes from the next round on. In a break, the button starts the next round early.

![The buttons of a round, and what ⋯ offers](images/focus-more.webp)

The sound needs an open Pi page that you have clicked at least once. In a tab in the background it can come up to a minute
late.

### The parked sessions

The stack opens the notes of all parked sessions. Answer a question right there, or press **Switch to this** to park what
you do now and go on with that one.

![Three parked sessions with a note each](images/focus-parked.webp)

**It is done** finishes the goal on the Desk and brings the parked sessions back one at a time, the ones that ask first.
**Not now** keeps them: a line in the sidebar says how many are parked, and each shows its note when you open it.
**Skip** leaves a note for later. **Remove note** and **Remove all** throw notes away, and the sessions stay as they are.

![Pick up where you were: the note of one session beside its question](images/focus-pick-up.webp)

![A focus on a phone](images/focus-phone.webp)

## Where was I?

Come back to a session after more than an hour in which something happened there, and a card above the message box says
what you wanted, what happened since, and what waits for you. It goes when you close it or go on.

**Go to the question** scrolls to the last answer. **Next** puts the first message you kept for later in the message box,
without sending it.

![The card above the message box, after three hours away](images/where.webp)

## Keep it for later in a session

- **Later**, beside Send, keeps what you wrote as a message for later. It waits above the message box, and the agent
  doesn't see it.
- **When the agent is done**, the first one comes up with **Send** and **Not yet**. Nothing is sent by itself.
- **The arrow** at the right makes them one line, which stays so in this session until you open it.

![Two messages for later and a sticky note above the message box](images/later.webp)

![The agent is done and the first message is offered](images/done.webp)

![The same, minimized to one line](images/line.webp)

**All** opens the Notes tab with every message in order, and the notes only for you. From ⋯ you start a session with
one, turn a message into a note for yourself or back, move it to Todo or Remember, or remove it.

![The Notes tab beside the chat](images/notes.webp)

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

A side chat reads, lists and searches files where the session works. It has no other tools, so it changes nothing and
runs no commands.

Side chats and what you keep are yours: other people in the session don't see them in their own list. For a side chat you
need to be allowed to write in the session.

## Limits

**Writing down and the Desk**

- The shortcut works inside Pi Roam only, not in other apps. On a phone, use the box on the Desk.
- Finding a place takes a small model request with the end of the session's chat, about 3,000 characters. Outside a
  session no model can be asked, so your words wait on the Desk as not sorted.
- A Desk holds 500 open things. They have no priorities, and don't sync with other apps.
- When a session is deleted, what you kept in it stays on the Desk to sort.
- Where was I? is one model request for each return. When you left is kept per browser, and so is whether the messages
  for later are minimized.

**Focus**

- One at a time, with up to six sessions in it. It is yours alone: others in the session see nothing of it.
- A pause lasts until you end it, and Away stays quiet as long. Only 8 hours after its start does
  a focus count as forgotten, and Away alerts again.
- Nothing is locked. A parked session you open says that you are focusing on something else.
- Each note is one small request to the model of that session, with the start of its chat and about its last 20,000
  characters, and a second one if no answer comes within 30 seconds. Without a model the note only says whether the
  session asks, works or is finished, and offers another try. So does a session that doesn't answer within 20 seconds,
  such as one whose agent still runs without this plugin.
- It parks sessions that ask you something, that you haven't read, or that did something in the last day, 12 at most. An
  empty session is left alone.
- The sound needs the page to stay open. Away's alerts reach you when it is closed.

**Side chats**

- A side chat uses the main chat's model. Pi loads only the models a session's own conversations chose.
- It knows the main chat from a digest: the newest 100,000 characters, with long tool output cut. It can read the files
  itself.
- The digest is sent anew for each side chat, so the first question doesn't profit from the main chat's prompt cache.
- A summary is a model request of its own over the whole side chat.
- What side chats cost isn't in the session's figures: Pi counts only the main chat and its subagents there.
