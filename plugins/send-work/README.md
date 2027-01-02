# Send work

One box for all your work. Write or say what should get done, from any app on your Mac or in Pi, and a session starts in
the place it belongs in.

![The page in Pi: the box, where it will go, and what was sent today](images/page.webp)

## When it helps

- **A bug you see while doing something else.** Press the shortcut over your terminal, write or say it, press Enter,
  and go on. The session starts in the right repo, with that place's instructions and memory.
- **Many places.** You don't look for the right one first. Pi reads what each of yours is for, and asks when two could
  be meant.
- **A quick question.** "How do I undo my last commit?" gets its answer in the box, in a session that deletes itself.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/send-work`. The page works wherever Pi runs.
The box over other apps needs Pi on a Mac with Apple's Command Line Tools 26 or later (`xcode-select --install`).
Dictation needs macOS 26 on top.

## The page

**Send work** is in Coding's sidebar, under New. While you write, Pi finds the place. Below your words it says where they
will go and why. Press the place to pick another one, a repo in it, an open session to go on in, or **Temporary**. Enter
sends, Shift+Enter starts a new line.

When two places fit, it asks before it sends anything:

![Which one do you mean, with two places and a reason each](images/which.webp)

Below the box is what you sent in the last week, with where it went and how it stands: working, asking you something,
stopped on an error, done. Press a line to open its session.

- **Move** takes the session to another place, with its chat and in that place's folder.
- **Undo**, for two minutes, deletes the session and puts your words back in the box. What the agent already changed in
  your files stays changed.
- **Another place** and **Take back** are on work that waits for a place, or couldn't be sent.

What you sent to a session that was open already can't be moved or undone.

<img src="./images/phone.webp" alt="The page on a phone, with the box at the bottom" width="300">

## Over any app

**⌥⇧Space** opens the box over whatever you are looking at.

![The box over other apps, with the place it found](images/mac.webp)

| Key | What it does |
| --- | --- |
| Enter | Sends it. When it asks, takes the first place. |
| Tab | Picks another place |
| ⌘1, ⌘2 | Takes that place when it asks |
| ⌘T | Makes it temporary |
| Esc | Closes the box and keeps your words |

After Enter the app below has the keyboard again. A line says where the work went for eight seconds, with **Open** and
**Undo**.

Hold the shortcut to talk, and let go to stop. You read the words before you send them. See [Dictation](#dictation).

## How it finds the place

1. **You name a repo.** `payments-api` or `github.com/you/payments-api` in the text is enough, and no model is asked. A
   repo whose name is a plain word, such as `website`, doesn't count, as you may mean something else.
2. **You don't.** A model reads your text, the names of your places and, with [Places](../places/README.md), what each is
   for and its repos. With a small model that takes 1 to 4 seconds and about 3,300 tokens for a dozen places.
3. **It isn't sure.** You pick. No session starts before that.

**The model gets your text before you send it**, each time you pause while writing, and each time costs its tokens. A
text that names a repo, or that you picked a place for, doesn't go to it.

It only looks at places you may start sessions in. Choose the model under **Finds the place with** in your
[preferences](#settings). A small, fast one is enough.

## Temporary sessions

A temporary session is for what you won't need tomorrow. It is in **Temporary** in the sidebar, which only you can open,
and is deleted for good a day after its last message. **Keep** moves it to a place of yours, and the chat goes on there.

Files its agent made stay on your disk. Delete those yourself.

From the box on your Mac, the answer comes in the box, and you can ask more.

## Dictation

On the Mac that Pi runs on, every message box in Pi has a microphone. Press it to talk, and again to stop. After ten
minutes it stops by itself.

![The microphone in a session's message box](images/microphone.webp)

macOS turns the sound into text on your Mac. It isn't kept or sent. The first time, macOS asks whether **Pi Send Work**
may use the microphone, and downloads the language if it isn't there. If you said no, allow it in System Settings,
Privacy & Security, Microphone.

It is the Mac's own microphone that listens, so only a page opened on that Mac at `localhost` shows it.

It gets names wrong at times: "pi-roam-plugins" can come out as "pie roam plugins". Correct the text, or pick the
place yourself.

## Settings

Under your name, **Preferences**:

![The shortcut, the language, the model and how long temporary sessions stay](images/settings.webp)

| Setting | What it does |
| --- | --- |
| Shortcut | Opens the box over any app. Press it, then the new keys, with at least one of ⌃, ⌥ or ⌘. ⌫ leaves it with none. |
| Dictation language | The Mac's own, until you choose one. |
| Finds the place with | The model that reads your text. Until you choose one, the model new sessions start with. |
| Temporary sessions | Deleted after an hour, a day, a week or 30 days without a message. At first a day. |

If the shortcut does nothing, another app may use it too. macOS doesn't always tell, so pick another one.

## With several people

Everyone has their own page, list and Temporary, once they may make places in this Pi. Others don't see **Send work**.
The box over other apps, its shortcut and the microphone are the owner's, whose Mac it is.

## With ADHD

[ADHD](../adhd/README.md) writes down thoughts for yourself, which no agent sees until you send them. Send work is for
work that Pi should start on now.

## How it works

- The box is a small Swift app, **Pi Send Work**, which the plugin compiles on its first start into Pi's cache folder and
  signs for this machine only. After an update that changes the app, macOS asks for the microphone again.
- To ask the model, the plugin starts a session called **Finding the place** in Temporary, and deletes it a minute after
  the last question. Meanwhile it takes about 130 MB of memory.
- If the model doesn't answer within 30 seconds, Pi asks you for the place.
