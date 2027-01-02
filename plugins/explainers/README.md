# Explainers

Ask how something works and get a page you can press and look into, instead of a wall of text. Point at any part for more on it, right
there.

![A page with a lane for each task and its saves, one save picked, and the chat beside it](images/large.webp)

## When it helps

- **You have to change something you don't know yet.** You see how it works before you read the code.
- **A long answer that you read twice.** What happens in order, or at the same time, is easier to see than to read.
- **"Is that so, or is it a guess?"** Below each part stands what the agent ran and what it only read.
- **One thing leads to the next.** You ask where you are curious, and the page grows there.

## Install

Explainers stands on [Artifacts](../artifacts/README.md). [Add](../../README.md#install-a-plugin) the folder `plugins/artifacts`
first, then `plugins/explainers`. [Guide](../guide/README.md) adds both with one button.

For the agent to see its pages, the computer it works on needs [agent-browser](https://github.com/vercel-labs/agent-browser):
`npm i -g agent-browser`, then `agent-browser install`. Without it the rest works.

## Ask

Say what you want to understand: "Explain to me how Pi keeps my work when it stops in the middle of something." The agent makes a
page by itself when you ask how something works, unless three sentences are enough. To be sure of one, add "build it visually".

The page opens over the whole window as soon as its first part is there, with the same chat beside it. Each part shows one idea. Many
can be pressed: step through a run, switch between two cases, move a number. **Make small** puts the page in a tab beside the chat.

![The page in a tab beside the chat](images/tab.webp)

## Go deeper

Point at anything in a picture and press **?**. **Explain this** asks at once, also without a word. Or write what you want to know
first. The **?** in the top right corner of a part is for all of it.

![A question on one save of the picture](images/ask.webp)

The answer opens below what you pointed at, and the list on the left shows it as new. You can ask again inside the answer, and fold it
away.

![The answer, below the part it is about](images/grown.webp)

**Comment** keeps a note for later instead. Comments are threads and go to Pi together, and **@Ana** asks Ana in their Inbox.
[Artifacts](../artifacts/README.md#comments) says more.

## Where it comes from

Below each part stands what it rests on:

- **Recorded**: the agent ran something and drew what happened. Press it for the command, the day and the recording itself.
- **Read in** a file or on a page: nothing was run. Press it for the lines as they were.
- **Changed since**: those lines, or a file the recording ran, are different now. Press it, then **Check it again**, and the agent
  looks and corrects the part. Lines that only moved don't count.
- **Pi gave no source for this**: take it as the agent's own word.

![What a part was recorded and read from](images/sources.webp)

## What the agent gets

A short guide to explaining well, which it reads once before the first part, and these tools, each named
`pedroklein__explainers__explainer__…`:

| Tool | What it does |
| --- | --- |
| `make`, `style` | makes an explainer in the session, or changes its look |
| `look` | reads how to explain well, and what the look has: its values, parts, rules and finished parts |
| `record` | keeps a file that a program wrote, JSON or text, for parts to draw from |
| `part` | makes a part as HTML, or changes it, says what it was read or recorded from, and answers what is wrong with it. As the answer to a comment it opens below what the comment is on |
| `check` | lists the parts whose files changed since they were read or run |
| `see` | looks at a picture of a part, and lists what is wrong with it |
| `show` | leaves a card with what is new since you last wrote |
| `read`, `source` | lists the parts and comments, or gives a part's HTML, also an earlier version |
| `reply` | answers a comment that needs no new part |
| `remove` | removes a part and what is below it |

An explainer can also live on a workstream or a project. The agent of every session in there can read and change it, and uses it when it is
named or when the session has none of its own. People still need to be Editors there to change it by hand.

## Limits

- A recording shows one run, not every case. It says so by naming the command and the day.
- The agent names the files a recording ran. A file it forgets, or one that those files use, gives no warning.
- Whether files changed is checked when the page opens and when the agent asks, not all the time. Web pages aren't checked.
- The agent can't use files with secrets as a source or a recording: files and folders that begin with a dot, keys and certificates.
  Lines it reads are kept with the page, so everybody in the session sees them.
- An explainer holds 100 parts and 40 recordings. A recording holds 500,000 bytes, and a source 4,000 characters.
- Parts are drawn in a sandboxed frame. They can load pictures and fonts from `https` addresses, but reach nothing of Pi's.
- The agent sees its pages only where agent-browser is installed. Without it, it still hears when something doesn't fit, once someone
  has the page open.
- There is no **Design system** tab here. **Dark** shows the look's other version, and the agent changes the look when you ask.
