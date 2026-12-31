# Mockups

The agent draws screens before it builds them. You look at them together: comment on any part, pick between options, leave
notes, and press through them as in the app.

![A changed mockup: the button on B now says the price, and a new screen is there](images/large.webp)

## When it helps

- **Before the code.** Three ways to do a screen, side by side, cost a minute. Building the wrong one costs a day.
- **"Not like that."** You point at the button instead of describing where it is.
- **Deciding with others.** Everyone sees the same screens, live, with each other's cursors, picks and comments.
- **Keeping one look.** Every screen follows your design system, or one of four finished looks.
- **"Is it what we agreed?"** The agent compares what it built with the mockup and lists what differs.
- **Making a plugin for Pi Roam.** Its part is drawn on Pi Roam's own pages, with Pi Roam's own parts.

## Install

Mockups stands on [Artifacts](../artifacts/README.md). [Add](../../README.md#install-a-plugin) the folder `plugins/artifacts` first, then
`plugins/mockups`. [Guide](../guide/README.md) adds both with one button.

For the agent to see its screens and check what it built, the computer it works on needs
[agent-browser](https://github.com/vercel-labs/agent-browser): `npm i -g agent-browser`, then `agent-browser install`. Without it
the rest works.

## Look at a mockup

Ask for one: "show me three ways to choose a hut, then payment". It opens over the whole window as
soon as the first screen is there, with the same chat beside it. It never opens over a message you are writing.

A card in the chat shows the screens small and opens the mockup again. After a later round there is a card with what
changed.

![The card in the chat, and the mockup in a tab beside it](images/tab.webp)

**Make small** puts the mockup in a tab beside the chat. In the large view, drag to move around, or scroll. Hold ⌘ (Ctrl outside
a Mac) and scroll, or pinch, to zoom. Any edge can be brought to the middle of the view. Press the percentage to see everything
again. With ⌘ or Ctrl held, drag a box around a part to zoom onto it, or click to zoom in (with Alt, out). Once you have
clicked on the canvas, **+** and **-** zoom too, and **0** shows everything. A mockup can have several pages, named at the top, and each stays where you left it. Drag the line beside the chat to
make the chat wider or narrower, or press the arrow keys on it. Double-click the line for the first width. Your browser
remembers the width for every mockup.

Go on in the chat. The agent changes the screens you talk about and leaves the others alone. **Changed** and **New** mark what
the last round did, and **Show before** shows how it was.

## Say what you think

- **Comment**: press a part of a screen, such as a button, and write. The comment stays on that part when the screen changes,
  also if the part moves. When the part is gone, the comment says so.
- **Pick** one of the options A, B and C.
- **Note**: a sticky note beside the screens. Drag notes where you want them. The agent leaves some too, about what it left out
  or guessed.

![A comment on the button of screen B](images/comment.webp)

The agent gets your picks with your next message. Comments wait until you send them, so write as many as you like and look
over them first.

### Send comments together

The **Comments** tab beside the canvas lists every comment and where it stands: not sent, waiting for a person, sent to Pi, or
answered. Press one to go to its part of the screen. Your own comments are ticked, other people's aren't. Tick what the
agent should get, add a line if you like, and press **Send 3 comments to Pi**. To say it in the chat instead, press **Add to
this message** above the message box.

![The Comments tab, with three comments ticked to go to Pi together](images/comments.webp)

In the tab beside the chat, and on a phone, the button with the number opens the list.

### Reply, and ask someone

Every comment is a thread, and anyone who may comment can reply. Replies between people don't start the agent. It reads the
thread when the comment is sent. The agent answers in the thread, and can ask you something there. **Resolve** puts a comment
away.

- **@Ana** asks Ana. The question comes to Ana's Inbox with the part it is about, and they can answer it there or in the
  thread. The comment waits for the answer and isn't sent until then. **Don't wait** takes the question back.
- **@Pi** sends that one comment to the agent at once. The others stay unsent.

![A reply that asks someone, with the names to choose from](images/thread.webp)

Point at something you said to get **Edit** and **Remove**. Changed words are marked as edited, and a comment the agent already
has waits to be sent again. You can remove your own comment until somebody else replies. Who may change the mockup can remove
anyone's words.

A long thread shows its first words and the newest replies, and scrolls in its own window. Earlier replies come when you
press for them, and long messages are cut until you open them.

## Press through it

**Play** shows one screen at a time. Press its buttons to go on, as in the app, or use the arrow keys. What you type on one
screen can show on the next, and long screens scroll.

![Playing the mockup, at the screen Map first](images/play.webp)

## Give it a look

A new mockup draws with one of four looks, each with finished parts, icons, charts and a dark version: **Work** for tools
people use all day, **Phone**, **Website** and **Console**. Say which you want, or let the agent choose.

![Two screens that follow the Work look](images/work.webp)

Screens have any size: a phone, a tablet on a counter, a desktop app, a whole public page or a wall of machines.

![One wide screen in the Console look, with 40 wind turbines](images/wall.webp)

The **Design system** tab shows what the screens are made of: what each colour is for, type, space, every part in its states,
rules, and good screens to copy. Press another main colour or other corners to try them on this mockup. **Dark** shows its
other version.

![The Design system tab, with colours to try and parts in their states](images/system.webp)

For a look of your own, ask: "make a design system from our app". The agent reads your styles and parts, and writes it down.
**Use in all of** your project, at the top of the tab, gives it to every session there. When it changes, all mockups
and [slides](../presentations/README.md) that draw with it change too. A mockup can also have no look at all.

## Check what was built

Once a screen is built, ask the agent to check it against the mockup. It opens the page, compares each part's words, colours,
sizes and corners, and fixes what it didn't mean. The **Built** tab shows both, side by side or one on top of the other, with a
list of what still differs.

![The mockup beside what was built, with two numbered differences](images/built.webp)

It finds the page at an address, or takes the one its browser is at, for pages behind a sign-in.

## With several people

Everyone who has the mockup open sees it change live. You see each other's cursors and who picked what. Press the faces to
see who is here and what each may do, and **Follow** to see what someone else sees.

![Three people on one mockup, with a comment by Ben](images/people.webp)

A comment you are still writing is yours alone. Once added, everyone sees it and can reply, and anyone who may comment can send
it. Pi gets each one with its writer's name. Viewers only look.

## Draw a part of Pi Roam

Ask for a mockup of a Pi Roam plugin and the agent draws only the plugin's own part. Pi Roam's page is around it. **Show it on**
switches between a session, a dark session, the start page and a phone. Besides a tab, it can draw a card in the chat, chips
below the message box, rows in the sidebar and a dialog.

![A plugin's tab on Pi Roam's session page](images/roam.webp)

The buttons, fields and switches are the running Pi Roam's own, with its fonts and colours. The agent looks up which parts and
icons there are, and hears about names it got wrong.

## What the agent gets

A short guide to drawing well, which it reads once when it starts drawing, and these tools, each named
`pedroklein__mockups__mockup__…`:

| Tool | What it does |
| --- | --- |
| `make`, `style` | makes a mockup in the session, or changes its look |
| `look` | reads how to draw well, and what the look has: its values, parts, rules and good screens |
| `screen` | draws a screen as HTML, or changes parts of one, and says what is wrong with it: cut off, too narrow, too small or hard to read |
| `start` | says which screens are about to change, so that you see it on them |
| `see` | looks at a picture of a screen, and lists what is wrong with it |
| `check` | compares a built page with its screen |
| `show` | leaves a card with what changed since you last wrote |
| `read`, `source` | lists what is on the mockup, gives one comment's thread, or gives a screen's HTML, also an earlier version |
| `reply`, `ask` | answers a comment, or asks you something on a part of a screen |
| `note`, `page`, `remove` | leaves a note, renames or removes a page, removes a screen or a note |
| `parts` | lists Pi Roam's parts and what they are for |

Design systems have their own, named `pedroklein__artifacts__system__…`: `make`, `write` and `read`.

A button with `data-to="pay"` leads to the screen `pay` in **Play**. A `data-name` on a part gives it a name, which is how a
comment finds it again.

A mockup can also live on a workstream or a project. The agent of every session in there can read and change it, and uses it when it is
named or when the session has none of its own. People still need to be Editors there to change it by hand.

## Limits

- Screens are drawn in a sandboxed frame. They can load pictures, styles and scripts from `https` addresses, but reach nothing
  of Pi's.
- The agent sees screens only where agent-browser is installed. Without it, it still hears when one doesn't fit or a script
  fails, once someone has the mockup open. Pi Roam's own parts can only be drawn while the session is open in a browser.
- The check compares one screen at one size with what is on the page. It says nothing about how the page behaves.
- An agent can't change a project's design system by itself. It changes a copy in its session, and you press the button.
- Pi Roam's pages were taken from 1.12.0. On a later version they may look a little off until the plugin is updated. The parts
  themselves are always the running version's.
- A thread holds 200 messages, and a mockup 500 comments. With a comment the agent gets the first words and the newest 12
  replies, and can read the earlier ones.
- Only people who may comment here can be asked with **@**. Viewers can't answer.
- In the tab beside the chat you see no cursors: the screens stand in another order there.
- The icons are [Lucide](https://lucide.dev)'s, and the fonts have Latin letters only. See
  [what comes from others](../artifacts/THIRD-PARTY.md).
