# Coordinator

One long chat for a bigger piece of work. The coordinator hands the work to threads, which are sessions of their own, and
their results come back to it. You keep talking in one place while several things get done.

![A coordinator's chat, with its threads beside it: one asks something, one works, one is done](images/coordinator.webp)

## When it helps

- **Work in several repos.** Each thread gets one repo, in a new worktree on a branch of its own.
- **Several things at once.** Four threads can work at the same time.
- **Work that takes days.** The chat stays short: long work happens in the threads, and the coordinator reads only what
  each one reports.

For one task, a normal session is simpler and cheaper.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/coordinator`. It needs no other plugin.

## Make one

In a place's **⋯** menu in the sidebar, choose **New…**, then **Coordinator**.

![The new coordinator's name, and whether it is Private](images/new.webp)

To make a session you already have a coordinator, press the **+** beside its tabs, then **New…**, **Coordinator**.

### In a Workstream

With the [Places](../places/README.md) plugin there is nothing to make. The message box of a Workstream has a switch:
**New session** or **Coordinator**. The first message to the coordinator makes it. From then on the page lists its
threads, and the switch starts on **Coordinator**.

![A Workstream's page: the message box goes to the coordinator, and its threads are below](images/workstream.webp)

## Threads

The **Threads** tab beside the chat shows what waits for you, what works and what is done. The button under the message box
opens it again.

- **Answer there.** What a thread asks can be answered in the list, without leaving the chat.
- **Open a thread** to read it or write in it. The coordinator is told what you said there.
- **Other sessions here** are the ones you started yourself. They don't report. **Let it report** makes one a thread, from
  that moment on.

The coordinator hears of each run once, when it ends: with its answer, or because it failed, was stopped or waits for you.
Reports are kept when Pi restarts.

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
can read. Participants can write to the coordinator and let a session report.

## On a phone

<img src="./images/phone.webp" alt="A Workstream with its coordinator's threads on a phone" width="300">

The threads are a tab next to the chat.

## What the agent gets

Only the coordinator's own agent has these:

| Tool | What it does |
| --- | --- |
| `pedroklein__coordinator__desk__start` | starts a thread on a task, in a repo or folder |
| `pedroklein__coordinator__desk__tell` | gives a thread more to do |
| `pedroklein__coordinator__desk__stop` | stops what a thread does now |
| `pedroklein__coordinator__desk__look` | every thread and how it stands |
| `pedroklein__coordinator__desk__answers` | what a thread answered lately, whole |

## Limits

- Each working thread is a process with a model of its own, so it costs memory and money. There is no limit on cost.
- Worktrees stay when a thread is done. Remove them with `repos` or git.
- A coordinator can't be the thread of another one, and a session reports to one coordinator only.
