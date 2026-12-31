# Artifacts

What [Mockups](../mockups/README.md), [Presentations](../presentations/README.md) and [Explainers](../explainers/README.md) share:
comments on any part, design systems, the large view with the chat beside it, and who is here. It does nothing by itself, and they
don't run without it.

![The Comments tab beside a mockup, with three comments ticked to go to Pi together](../mockups/images/comments.webp)

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/artifacts`, before the ones that stand on it.
[Guide](../guide/README.md) adds it for you when you add one of them.

**Did you have Mockups before Artifacts existed?** Add Artifacts, then press **Apply** for Mockups on the Plugins page. Your comments,
looks and design systems move over by themselves.

## What it does

- **Comments**: on any part of what an agent drew. They wait until you send them, several at once or with a message. A list shows
  where each one stands.
- **Threads**: people reply to each other without starting the agent. **@Ana** asks Ana in their Inbox, **@Pi** sends one comment at
  once.
- **Second thoughts**: change your own words, or remove them, with the links beside your name. If the agent had read them, the
  comment goes back to the ones that aren't sent. Who may change the artifact can remove other people's words, and the agent's.
- **Design systems**: one for a session or a whole project, used by all kinds alike. There are four finished looks to begin
  with: Work, Phone, Website and Console.
- **The large view**: the drawing over the whole window, with the same chat beside it, as wide as you like.
- **People**: whose cursor is where, who may do what, and following what someone else sees.
- **The agent's eyes**: with [agent-browser](https://github.com/vercel-labs/agent-browser), it looks at what it drew and hears what
  doesn't fit.

## What the agent gets

Tools for design systems, named `pedroklein__artifacts__system__…`: `make`, `write` and `read`. The tools for drawing and comments
belong to each kind of artifact.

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

- A thread holds 200 messages, and an artifact 500 comments. With a comment the agent gets the first words and the newest 12 replies,
  and can read the earlier ones.
- Only people who may comment can be asked with **@**. Viewers can't answer.
- An agent can't change a project's design system by itself. It changes a copy in its session, and you press the button.
- The icons are [Lucide](https://lucide.dev)'s, and the fonts have Latin letters only. See [what comes from others](THIRD-PARTY.md).
