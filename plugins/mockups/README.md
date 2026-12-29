# Mockups

The agent draws screens before it builds them. You look at them together: comment on any part, pick between options, leave
notes, and press through them as in the app.

![A changed mockup: the button on B now says the price, and a new screen is there](images/large.webp)

## When it helps

- **Before the code.** Three ways to do a screen, side by side, cost a minute. Building the wrong one costs a day.
- **"Not like that."** You point at the button instead of describing where it is.
- **Deciding with others.** Everyone sees the same screens, live, with each other's cursors, picks and comments.
- **Making a plugin for Pi Roam.** Its part is drawn on Pi Roam's own pages, with Pi Roam's own parts.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/mockups`.

## Look at a mockup

Ask for one: "show me three ways to choose a hut, then payment". It opens over the whole window as
soon as the first screen is there, with the same chat beside it. It never opens over a message you are writing.

A card in the chat shows the screens small and opens the mockup again. After a later round there is a card with what
changed.

![The card in the chat, and the mockup in a tab beside it](images/tab.webp)

**Make small** puts the mockup in a tab beside the chat. In the large view, drag to move around, or scroll. Hold ⌘ (Ctrl outside
a Mac) and scroll, or pinch, to zoom. Press the percentage to see everything again. A mockup can have several pages, named
at the top.

Go on in the chat. The agent changes the screens you talk about and leaves the others alone. **Changed** and **New** mark what
the last round did, and **Show before** shows how it was.

## Say what you think

- **Comment**: press a part of a screen, such as a button, and write. The comment stays on that part when the screen changes,
  also if the part moves. When the part is gone, the comment says so.
- **Pick** one of the options A, B and C.
- **Note**: a sticky note beside the screens. Drag notes where you want them. The agent leaves some too, about what it left out
  or guessed.

![A comment on the button of screen B](images/comment.webp)

The agent gets your comments and picks with your next message, so collect as many as you like. The message box says what
goes along. The agent answers in the comment, and can ask you something there. **Resolve** puts a comment away.

## Press through it

**Play** shows one screen at a time. Press its buttons to go on, as in the app, or use the arrow keys.

![Playing the mockup, at the screen Map first](images/play.webp)

## With several people

Everyone who has the mockup open sees it change live. You see each other's cursors and who picked what. Press the faces to
see who is here and what each may do, and **Follow** to see what someone else sees.

![Three people on one mockup, with a comment by Ben](images/people.webp)

A comment you are still writing is yours alone. Once added, everyone sees it, and Pi hears all of them when any of you sends
a message, each with its writer's name. Viewers only look.

## Draw a part of Pi Roam

Ask for a mockup of a Pi Roam plugin and the agent draws only the plugin's own part. Pi Roam's page is around it. **Show it on**
switches between a session, a dark session, the start page and a phone.

![A plugin's tab on Pi Roam's session page](images/roam.webp)

The buttons, fields and switches are the running Pi Roam's own, with its fonts and colours. The agent looks up which parts there
are, and hears about names it got wrong.

## What the agent gets

A short guide to drawing well, which it reads once when it starts drawing, and these tools, each named
`pedroklein__mockups__mockup__…`:

| Tool | What it does |
| --- | --- |
| `make` | makes a mockup in the session |
| `screen` | draws a screen as HTML, or changes parts of one |
| `start` | says which screens are about to change, so that you see it on them |
| `show` | leaves a card with what changed since you last wrote |
| `read`, `source` | lists what is on the mockup, or gives a screen's HTML, also an earlier version |
| `reply`, `ask` | answers a comment, or asks you something on a part of a screen |
| `note`, `page`, `remove` | leaves a note, renames or removes a page, removes a screen or a note |
| `parts` | lists Pi Roam's parts and what they are for |

A button with `data-to="pay"` leads to the screen `pay` in **Play**. A `data-name` on a part gives it a name, which is how a
comment finds it again.

## Limits

- Screens are drawn in a sandboxed frame. They can load pictures, styles and scripts from `https` addresses, but reach nothing
  of Pi's.
- The agent can't see the screens. It hears when one doesn't fit its size, when a script fails and when a part's name is wrong,
  but only once someone has the mockup open.
- Pi Roam's pages were taken from 1.12.0. On a later version they may look a little off until the plugin is updated. The parts
  themselves are always the running version's.
- In the tab beside the chat you see no cursors: the screens stand in another order there.
- There are no design systems yet, and no check of what was built against the mockup.
