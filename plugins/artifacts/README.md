# Artifacts

You install Artifacts only because [Mockups](../mockups/README.md), [Presentations](../presentations/README.md) or
[Explainers](../explainers/README.md) need it. It does nothing by itself, and they don't run without it. It holds what the three
share: comments on any part, design systems, the large view with the chat beside it, and who is here.

![The Comments tab beside a mockup, with three comments ticked to go to Pi together](../mockups/images/comments.webp)

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/artifacts`, before the ones that stand on it.
[Guide](../guide/README.md) adds it for you when you add one of them.

**Did you have Mockups before Artifacts existed?** Add Artifacts, then press **Apply** for Mockups on the Plugins page. Your comments,
looks and design systems move over by themselves.

## Comments

Press a part of what the agent drew, and write. In a tab beside the chat, press **Comment** first. In an explainer, point at the part
and press **?**. The comment stays on its part when the drawing changes, also if the part moves. When the part is gone, the comment
says so.

A comment you are still writing is yours alone. Once added, everyone who can open the drawing sees it. The agent doesn't get it until
it is sent, so write as many as you like and look over them first.

### Send them together

The **Comments** tab, beside **Chat** in the large view, lists every comment by where it stands: not sent yet, waiting for a person,
sent to Pi, or answered by Pi. Press one to go to its part. In a tab beside the chat, and on a phone, the button with the number opens
the list.

Your own comments are ticked, other people's aren't. Tick what the agent should get, add a line if you like, and press **Send 3
comments to Pi**. To say it in the chat instead, press **Add to this message** at the message box, and they go with your message. The
agent gets each comment with its writer's name.

### Reply, and ask someone

Every comment is a thread, and anyone who may comment can reply. Replies between people don't start the agent. It reads the thread
when the comment is sent, answers in it, and can ask you something there. **Resolve** puts a comment away, and a new reply opens it
again.

- **@Ana** asks Ana. The question comes to Ana's Inbox with the part it is about. Ana can answer it there or in the thread, or press
  **No answer needed**. The comment waits for the answer and isn't sent until then. **Don't wait** takes the question back.
- **@Pi** sends that one comment to the agent at once. The others stay unsent.

![A reply that asks someone, with the names to choose from](../mockups/images/thread.webp)

### Change or remove your words

Point at something you said to get **Edit** and **Remove**. Changed words are marked as edited. If the agent had read them, the comment
waits to be sent again. You can remove your own comment until somebody else replies. Who may change the drawing can remove anyone's
words, and the agent's.

## Design systems

Four finished looks come with it, each with parts, icons, charts and a dark version: **Work**, **Phone**, **Website** and **Console**. For
one of your own, ask: "make a design system from our app". The agent reads your styles and parts, and writes it down.

It belongs to the session at first. **Use in all of** your project, on the **Design system** tab of a mockup or a deck, gives it to
every session there. When it changes, all mockups, slides and explainers that draw with it change too.

## The large view

A drawing opens over the whole window, with the same chat beside it. Drag the line between them to make the chat wider or narrower, or
press the arrow keys on it. Double-click it for the first width. Your browser remembers the width for everything you open this way.
**Make small** puts the drawing in a tab beside the chat.

Press the faces to see who is here and what each may do, and **Follow** to see what someone else sees.

## What the agent gets

Tools for design systems, named `pedroklein__artifacts__system__…`: `make`, `write` and `read`. The tools for drawing and comments
belong to each kind of artifact.

With [agent-browser](https://github.com/vercel-labs/agent-browser) on the computer it works on, the agent can look at what it drew.
Without it, it only hears what doesn't fit, once someone has the drawing open.

## Make your own kind

An artifact is any thing whose kind has the ticks `read`, `join` and `edit`. Artifacts knows no kind by name. It keeps comments and
looks by the thing they are on, and asks the kind's own tools to read and answer them. A kind keeps its own content, its page and its
tools, and decides which of the shared parts it uses. Let agents `edit` as Participants, since that is all a session's agents are on
what lives above their session, such as on its workstream.

1. Require `pedroklein.artifacts` in `plugin.json`.
2. Copy `share/` into your plugin as `artifacts/`. It holds the contracts and small helpers a kind builds with. In this repository
   `./scripts/share.sh` copies it, and the checks compare the copies.
3. Draw the page with the parts of `share/web.tsx` and `share/drawing.tsx`: `Large`, `Small`, `Card`, the comments and `Frame`. Each takes
   your words, buttons and tabs.
4. Give your agent the tools `read` and `reply`, which it uses to go through comments.

[Presentations](../presentations/README.md) and [Explainers](../explainers/README.md) are the smaller examples.

## Limits

- A thread holds 200 messages of up to 4,000 characters, and a drawing 500 comments. With a comment the agent gets the first words and
  the newest 12 replies, and can read the earlier ones.
- Only people who may comment can be asked with **@**, at most 10 in one message. Viewers only look.
- An agent can't change a project's design system by itself. It changes a copy in its session, and you press **Change it for all of**
  your project.
- The icons are [Lucide](https://lucide.dev)'s, and the fonts have Latin letters only. See [what comes from others](THIRD-PARTY.md).
