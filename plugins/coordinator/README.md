# Coordinator

One long chat for a bigger piece of work. The coordinator hands the work to threads, which are sessions of their own, and
their results come back to it. You keep talking in one place while several things get done.

![A coordinator's chat, with its threads beside it: one asks something, one works, one is done](images/coordinator.webp)

## When it helps

- **Work in several repos.** Each thread gets one repo, in a new worktree on a branch of its own.
- **Several things at once.** Four threads can work at the same time. What comes after that waits until one is done.
- **Work that takes days.** The chat stays short: long work happens in the threads, and the coordinator reads only what
  each one reports.

For one task, a normal session is simpler and cheaper.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/coordinator`. It needs no other plugin.

## Make one

In a place's **⋯** menu in the sidebar, choose **New…**, then **Coordinator**.

![The new coordinator's name, and whether it is Private](images/new.webp)

To make a session you already have a coordinator, press the **+** beside its tabs, then **New…**, **Coordinator**.

### One in each place

A place has one coordinator. It is on top of its place in the sidebar, with an icon of its own. When there is one already,
**New…**, **Coordinator** offers **Open it** instead of making another.

- **Archived.** **New…**, **Coordinator** offers **Bring it back**, with its chat and its threads. It then hears what they
  did in the meantime.
- **Deleted.** The place is free for a new one.
- **Private.** A Private coordinator counts only for the people who can open it. Others can still make one, and don't learn
  that yours exists.
- **A second one**, such as one moved there, keeps working. Its Threads tab offers to make it a normal session.

### In a Workstream

With the [Places](../places/README.md) plugin there is nothing to make. The message box of a Workstream has a switch:
**New session** or **Coordinator**. The first message to the coordinator makes it, or brings an archived one back. From then
on the page lists its threads, and the switch starts on **Coordinator**.

![A Workstream's page: the message box goes to the coordinator, and its threads are below](images/workstream.webp)

## Threads

The **Threads** tab beside the chat shows what needs your attention, what works and what is done. It opens by itself the
first time you open the coordinator. The button under the message box opens it again.

- **Needs attention** is on top: threads that ask you something, and those that failed or were stopped.
- **Done** means that a thread has answered. Press the heading to fold it. It stays folded in this browser, and still says how
  many answers you haven't read.
- **Archived** threads are finished. The coordinator archives one after it checked the work and nothing is left there. It can't
  archive one with changes that aren't merged into the main branch unless you said, after its last report, that they are
  fine or that the list should be tidied up. You can archive threads yourself: all that are done with **Archive all**, or
  one in its **⋯** menu.
- **Other sessions here** are the ones you started yourself. They don't report. **Let it report** makes one a thread, from
  that moment on. **Stop its reports** in its **⋯** menu takes that back.

What a thread asks can be answered in the list, without leaving the chat. Open a thread to read it or write in it: the
coordinator is told what you said there.

Give more work to a thread by telling the coordinator. It looks for the thread that did the earlier part, archived or not,
and gives it the new work, so the thread still knows the code and has its branch. An archived thread can't be opened until it
is back: the coordinator does that by itself, and **Bring back** does it for you.

The coordinator hears of each run once, when it ends: with its answer, or because it failed, was stopped or waits for you.
Reports are kept when Pi restarts.

## Long chats

A coordinator's chat can go on for weeks. When it gets too long for the model, its older part is replaced by a summary, and
the last messages stay word for word. A coordinator's summary keeps what you asked for in your words, what was decided and
why, what is still open and what it promised you. The real list of its threads is added below. You can still scroll up and
read everything.

- **When.** Near 400,000 tokens on models that hold more, since each answer costs as much as the chat is long. On other models
  when Pi Roam does it. Your own settings for the chat win.
- **By hand.** Type `/compact`, and what matters to you if you like.
- **Decisions last longer than the chat.** When you decide something, the coordinator saves it in the place's memory at
  once, if the place has one, as a Workstream does.

## Coordinators that write to each other

When something in another place matters, the coordinator can write to the coordinator there. Ask it to, or let it suggest
it. You see the message first, on a card:

![A card with the message to the coordinator of Faster search, and the buttons Don't send and Send](images/message.webp)

Change the text if you want, then press **Send**. Nothing leaves before that. The other coordinator gets the message with
your name on it, and its answer comes back into your chat by itself.

![The message was sent, and the other coordinator's answer is in the chat](images/answered.webp)

- **One answer for each message.** To say more, a coordinator writes a new message, and that is a new card.
- **Who reads it.** The card names who can read the message there. When one of them can't open your coordinator, it warns
  you.
- **Answers go out without a card**, as long as everyone who can read them there can also open the coordinator that
  answers. If someone can't, the people on its side see the answer on a card first.
- **Information, not orders.** The other coordinator starts threads for a message only if whoever sent it may also write to
  that coordinator. Otherwise it asks someone there.
- **Private coordinators** can write to others and get their answer, but nobody can write to them first.

### Keep places apart

Coordinators can write to each other where Pi Roam lets sessions do so, which is everywhere in one Pi unless you change
it. To close a place off, open its settings, then **Agent to agent**, **Override here**. No messages go in or out from then
on, except the answer to one that was already sent.

This card is only for coordinators. Other sessions and threads can still use Pi Roam's own Agent to agent tools, which
send without asking you.

## Where threads work

| The coordinator names | The thread works in |
| --- | --- |
| a repo | a new worktree of it, made with the [`repos`](https://github.com/PedroKlein/tools) command |
| a folder | that folder |
| nothing | the folder new sessions start in here |

Without `repos`, name folders. Two threads in one folder can get in each other's way.

Threads run on the model new sessions get in that place (its **Session defaults**), not on the coordinator's.

## With several people

A coordinator's threads can be read by everyone in the place, as other sessions there. Those of a Private coordinator are
Private to the person who made it. A thread that someone makes Private later stops reporting to a coordinator that others
can read. Participants can write to the coordinator and let a session report. A thread whose question only others can
answer is listed under **Waiting for someone else**.

## On a phone

<img src="./images/phone.webp" alt="A Workstream with its coordinator's threads on a phone" width="300">

The threads are a tab next to the chat.

## What the agent gets

The coordinator's main agent is told how to work with threads and other coordinators, and has these tools. No other session
or subagent has them:

| Tool | What it does |
| --- | --- |
| `start_thread` | starts a thread on a task, in a repo or folder |
| `tell_thread` | gives a thread more to do, and brings it back first if it is archived |
| `stop_thread` | stops what a thread does now |
| `list_threads` | every thread and how it stands, or the archived ones |
| `archive_threads` | archives finished threads |
| `read_thread` | what a thread answered lately, whole |
| `list_coordinators` | the coordinators it can write to |
| `write_coordinator` | shows people a message to another coordinator, to send or not |
| `answer_coordinator` | answers a message of another coordinator, once |

## Limits

- Each working thread is a process with a model of its own, so it costs memory and money. There is no limit on cost.
- Worktrees stay when a thread is done or archived. Remove them with `repos` or git. An archived thread whose folder is gone
  can't get more work.
- Unmerged changes are only noticed for threads that were given a repo or a folder, and only as far as the last fetch.
- A coordinator can't be the thread of another one, and a session reports to one coordinator only.
- Coordinators write to each other only within one Pi.
