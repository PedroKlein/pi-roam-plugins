# Send work

One box for all your work. Write or say what should get done, from any app on your Mac or in Pi, and a session starts in
the place it belongs in.

![The page in Pi: the box, where it will go, and what was sent today](images/page.webp)

## When it helps

- **A bug you see while doing something else.** Press the shortcut over your terminal, say it, press Enter, and go on. The
  session starts in the right repo, with that place's instructions and memory.
- **Many places.** You don't look for the workstream first. Pi reads what each of yours is for, and asks when two could
  be meant.
- **A quick question.** "How do I undo my last commit?" gets its answer in the box, in a session that deletes itself.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/send-work`. The page works wherever Pi runs. The box over other apps needs Pi on a Mac with Apple's Command
Line Tools (`xcode-select --install`), and dictation needs macOS 26 on top.

## The page

**Send work** is in Coding's sidebar, under New. While you write, Pi finds the place. The button in the box says where it
will go and why, and lets you pick another place, a repo in it, or an open session to go on in.

When two places fit, it asks before it sends anything:

![Which one do you mean, with two places and a reason each](images/which.webp)

Below the box is what you sent, with where it went and how it stands: working, asking you something, done. **Move** takes
the session to another place, with its chat and in that place's folder. For two minutes **Undo** deletes the session and
puts your words back in the box.

<img src="./images/phone.webp" alt="The page on a phone, with the box at the bottom" width="300">

## Over any app

**⌥⇧Space** opens the box over whatever you are looking at.

| Key | What it does |
| --- | --- |
| Enter | Sends it. When it asks, takes the first place. |
| Tab | Picks another place |
| ⌘1, ⌘2 | Takes that place when it asks |
| ⌘T | Makes it temporary |
| Esc | Closes the box and keeps your words |

After Enter the app below has the keyboard again. A line says where the work went for eight seconds, with **Open** and
**Undo**.

Hold the shortcut to talk, and let go to stop. You read the words before you send them.

## How it finds the place

1. **You name a repo.** `payments-api` or `github.com/you/payments-api` in the text is enough, and no model is asked. A repo
   whose name is a plain word, such as `website`, doesn't count, as you may mean something else.
2. **You don't.** A model reads your text, the names of your places and, with [Places](../places/README.md), what each is for
   and its repos. With a small model that takes 3 to 4 seconds and about 3,300 tokens for a dozen places.
3. **It isn't sure.** You pick. Nothing is sent before that.

It only looks at places you may start sessions in. Choose the model under **Finds the place with** in your preferences.
A small, fast one is enough.

## Temporary sessions

A temporary session is for what you won't need tomorrow. It is in **Temporary** in the sidebar, which only you can open, and is
deleted for good a day after its last message. **Keep** moves it to a place of yours, and the chat goes on there.

From the box on your Mac, the answer comes in the box, and you can ask more.

## Dictation

On the Mac that Pi runs on, every message box in Pi has a microphone. Press it to talk, and again to stop.

![The microphone in a session's message box](images/microphone.webp)

macOS turns the sound into text on your Mac. It isn't kept or sent. The first time, macOS asks whether **Pi Send Work** may
use the microphone. Allow it later in System Settings, Privacy & Security, Microphone.

It gets names wrong at times: "pi-roam-plugins" can come out as "pie roam plugins". Correct the text, or pick the
place yourself.

## Settings

Under your name, **Preferences**:

![The shortcut, the language, the model and how long temporary sessions stay](images/settings.webp)

If the shortcut does nothing, another app may use it too. macOS doesn't tell, so pick another one.

## With several people

Everyone has their own page, list and Temporary, once they may make places in this Pi. The box over other apps, its
shortcut and the microphone are the owner's, whose Mac it is.

## With ADHD

[ADHD](../adhd/README.md) writes down thoughts for yourself, which no agent sees until you send them. Send work is for work that
Pi should start on now.

## How it works

- The box is a small Swift app, **Pi Send Work**, which the plugin compiles on its first start into Pi's cache folder and
  signs for this machine only. After an update that changes the app, macOS asks for the microphone again.
- Only a page opened on that Mac shows the microphone, as it is the Mac's own that listens. A dictation ends by itself
  after ten minutes.
- To ask the model, the plugin starts a session called **Finding the place** in Temporary, and deletes it a minute after
  the last question. Meanwhile it takes about 100 MB of memory.
- What you sent stays in the list for a week.

## Tell it about places from your plugin

A plugin with places of its own can say what they are for, and which repos they have. Copy the contract `PlaceNotes`
from [contract.server.ts](https://github.com/PedroKlein/pi-roam-plugins/blob/main/plugins/send-work/contract.server.ts) instead of
importing it. [testing/place-notes](https://github.com/PedroKlein/pi-roam-plugins/blob/main/testing/place-notes/server.ts) is a small
example.
