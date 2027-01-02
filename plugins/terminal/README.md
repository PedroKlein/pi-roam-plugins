# Terminal

lazygit, nvim, your dev server or a deploy, one key away from the chat. They open in the folder where Pi works, so there
is no `cd` to type, and Pi can go on by itself when one ends.

![lazygit in a window over the session, with the changes Pi made](images/window.webp)

## When it helps

- **Looking at what Pi changed.** Press the key for lazygit and you see the diff of this session's worktree. Press it
  again and you are back in the chat, with lazygit still open behind it.
- **The same few commands every day.** Save the dev server, the tests and the database once for a place, and they are in
  every session there.
- **Work that takes minutes.** Pi starts the deploy, ends its turn, and goes on when the deploy ends or prints an error.
- **An error in a terminal.** Select it and it is in your next message.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/terminal`.

The apps themselves (lazygit, nvim and so on) must be installed on the machine Pi works on. The list says which are not.

## Open something

**Ctrl+Shift+A**, or the terminal button under the message box, opens the list. Pick an app, or type any command and run
it. ⌘ Enter (Ctrl Enter elsewhere) opens it beside the chat instead of in a window, or the other way round.

![The list: what runs in this session, the apps of this place, and the ones for everywhere](images/open.webp)

Four apps are there from the start: lazygit (Ctrl+Shift+G), lazydocker (Ctrl+Shift+D), k9s (Ctrl+Shift+U) and nvim
(Ctrl+Shift+E). The keys are the same on a Mac. An app's key opens it, hides its window and shows it again. The app keeps
running and is never started twice in the same folder. ⌘K finds the apps by name too.

Escape goes to the app in the terminal, since lazygit and nvim need it. When you quit a saved app that shows as a window,
its terminal closes too. It stays after an error, so you can read it, and when the app is set to tell Pi.

## In a window or beside the chat

A window suits an app that fills the screen. A dev server is better beside the chat. Each app has its own setting for it,
and **Move beside the chat** and **Open as window** move an open one.

![The dev server beside the chat, with an error selected](images/beside.webp)

Select lines and press **Add to message** to send them to Pi with your next message, or **Copy**.

On a phone the window fills the screen, with keys such as Ctrl, Esc, Tab and the arrows.

<img src="./images/phone.webp" alt="lazygit on a phone" width="300">

## Where it opens

In the folder where Pi works in this session at that moment, on the same machine. If Pi moved to a worktree, so does the
next terminal. Terminals that are open stay where they are. The line at the bottom says the repo and the branch.

To open somewhere else, press the button next to **Opens in** and pick by name:

![Places to open in: the repo's worktrees, the workstream's other repos, or another folder](images/where.webp)

- another worktree of the same repo, with how many files changed there
- another repo of the workstream, when [Places](../places/README.md) is installed
- any other folder

The same app in two folders is two terminals. A session without a folder asks you to pick one first.

## Save your own apps

**Edit apps** in the list opens the apps of this place. A new app belongs to the place you are in, and the places below it
have it too. An app with the same name in a nearer place wins.

![The apps of a workstream, with the one that deploys open](images/apps.webp)

| Setting | What it does |
| --- | --- |
| Opens in | Where Pi works, or always one repo of the workstream. It keeps the repo's name, not a path, so it works on every machine that has the repo. |
| Shows as | In the window or beside the chat. |
| Key | Opens it, and hides its window. |
| Tell Pi when it ends | Pi goes on with the last 30 lines. **Also when it prints** takes a regular expression, such as `error\|failed`, and ignores upper and lower case. |
| Pi may start it | Off at first. Agents see and start only the apps where this is on. |

Only people can change the apps, because one key runs what is saved there. They need to be an Editor of the place.

## Let Pi wait

Say "deploy to staging and check it" and Pi starts the app, then ends its turn. A line under the message box says what it
waits for, with **Stop waiting**. You can write to Pi meanwhile.

![Pi waits for the deploy](images/waiting.webp)

When it ends, a card shows how, with the last lines, and Pi goes on. If it printed what Pi waits for, Pi goes on at once
and still hears about the end.

![The deploy ended with an error](images/ended.webp)

Pi can also wait for a terminal you opened yourself: "tell me when the tests in terminal 2 are done".

## Good to know

- These are Pi Roam's own terminals, so **New terminal** and its pane still work, and show the same ones.
- Opening an app takes an Editor of the session: whoever types into a terminal there can do what Pi can.
- A session can run 8 terminals that were started through this plugin or by agents at the same time.
- Archiving a session ends its terminals. They keep running when Pi Roam restarts.
- Icons in nvim and lazygit need a [Nerd Font](https://www.nerdfonts.com) on the device you look from: Symbols, Hack,
  JetBrainsMono, FiraCode or MesloLGS.
- The plugin uses parts of Pi Roam's terminals that aren't public yet. An update of Pi Roam can break it until the plugin
  is updated too. It is tested on Pi Roam 1.12.0.
- [Guard](../guard/README.md) checks the commands agents write. It doesn't check a saved app that an agent starts, so turn
  on **Pi may start it** only for commands you would let it run.
