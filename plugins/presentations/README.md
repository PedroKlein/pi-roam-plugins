# Presentations

The agent makes slides with you: you say what the talk is about, point at what to change, and present from the same page while
others follow in their own Pi Roam.

![Six slides in the large view, with what to say below and the chat beside them](images/large.webp)

## When it helps

- **Ten minutes for people who have to decide.** You bring the facts. The agent finds the order, draws the slides and writes what
  you say beside each one.
- **"Not like that."** You press the chart and write what is wrong with it, instead of describing where it is.
- **Everyone on the same slide.** People watch in their own browser, and can look around by themselves and come back.
- **One look.** Slides follow the same design system as your [mockups](../mockups/README.md), or one of four finished looks.

## Install

Presentations stands on [Artifacts](../artifacts/README.md). [Add](../../README.md#install-a-plugin) the folder `plugins/artifacts`
first, then `plugins/presentations`. [Guide](../guide/README.md) adds both with one button.

For the agent to see its slides, the computer it works on needs [agent-browser](https://github.com/vercel-labs/agent-browser):
`npm i -g agent-browser`, then `agent-browser install`. Without it the rest works.

## Make a talk

Ask for one, and say who listens and how long you have: "ten minutes for the transport committee on Tuesday, about two late
buses". The slides open over the whole window as soon as the first one is there, with the same chat beside them.

Go on in the chat: "put the costs before the plan", "slide 3 needs a chart". The agent changes the slides you talk about and
leaves the others alone. A card in the chat opens them again, and says after a later round how many changed.

**All slides** shows them side by side, and **Full screen** one alone. The arrow keys go from slide to slide. **Make small** puts the
deck in a tab beside the chat.

![The deck in a tab beside the chat, with one comment to send](images/tab.webp)

The **Design system** tab in the large view shows what the slides are made of: colours, type, rules. Press another main colour to
try it on this deck. **Dark** shows the look's other version.

## Say what to change

Press a part of a slide, such as the chart, and write. In the tab beside the chat, and on a phone, press **Comment** first. The
comment stays on that part when the slide changes.

![A comment on the chart of slide 3](images/comment.webp)

Comments wait until you send them, several at once. They are threads: colleagues reply, **@Ana** asks Ana in their Inbox, and
**@Pi** sends that one at once. [Artifacts](../artifacts/README.md#comments) says more.

## Present

**Present** is on the card in the chat, in the tab and in the large view, for anyone who may comment. It turns your page into the
presenter's: the slide, the next one, what you say, the time and how many slides are left. **Next**, the arrow keys, the space bar and
clickers that send Page Down go on. The small and the large **A** change the size of your notes.

![The presenter's page, with the notes, the next slide and who is watching](images/presenter.webp)

Everyone else in the session is asked to **Watch**. They see your slide change with you. **Look around** lets them go to other
slides by themselves, and a button takes them back to you. Each of them sees comments there only after pressing **Comment**.
**Leave** is for one person, and **Stop** on your page ends it for all.

- **On a projector**: open the session in a second window and press **Open** on the deck's card. It follows your presenter's page at
  once. Press **Full screen** there and move that window to the projector. Your notes stay with you.
- **From a phone**: the presenter's page fits one, so the phone can turn the slides on the big screen.

![The presenter's page on a phone](images/phone.webp)

## Send it to someone

**PDF** in the large view opens your browser's print window with one slide on each page. Choose **Save as PDF** there. Your notes
aren't in it. It prints what you see, so press **Dark** or **Light** before. On a phone there is no **PDF** button.

## What the agent gets

A short guide to good slides, which it reads once before the first one, and these tools, each named
`pedroklein__presentations__deck__…`:

| Tool | What it does |
| --- | --- |
| `make`, `style` | makes a deck in the session, or changes its look |
| `look` | reads how to make good slides, and what the look has: its values, parts, rules and finished slides |
| `slide` | makes a slide as HTML, or changes its text, place or notes, and says what is wrong with it: cut off, too small or hard to read |
| `start` | says which slides are about to change, so that you see it on them |
| `see` | looks at a picture of a slide, and lists what is wrong with it |
| `show` | leaves a card with what changed since you last wrote |
| `read`, `source` | lists the slides, notes and comments, or gives a slide's HTML, also an earlier version |
| `reply`, `ask` | answers a comment, or asks you something on a part of a slide |
| `remove` | removes a slide |

A deck can also live on a workstream or a project. The agent of every session in there can read and change it, and uses it when it is
named or when the session has none of its own. People still need to be Editors there to change it by hand.

## Limits

- It doesn't open or make PowerPoint or Keynote files.
- A deck holds 200 slides.
- Slides are 16:9, 1280 × 720. They stand still: no animations between or on them.
- Slides are drawn in a sandboxed frame. They can load pictures and fonts from `https` addresses, but reach nothing of Pi's.
- People watch only where they can open the session. Someone without a sign-in to your Pi gets the PDF.
- One person presents at a time. If their page closes, the presentation ends for all.
- The agent sees slides only where agent-browser is installed. Without it, it still hears when something doesn't fit, once someone
  has the deck open.
- The PDF comes from your browser. It was tried in Chrome.
