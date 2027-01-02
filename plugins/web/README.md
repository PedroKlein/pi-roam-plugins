# Web

Agents search the web and read pages, and you see which passage each answer rests on.

![An answer with numbered sources, and the passage behind the first one beside the chat](images/sources.webp)

## When it helps

- **Answers you can check.** A number in the answer opens the exact passage it came from. A quote that isn't on the page
  is refused, so a number never points at something the agent made up.
- **Your say in the sources.** Drop an outdated page, add one the agent missed, or ask for one it found and didn't read.
- **Search that doesn't stop.** Providers are tried in your order. When one fails, the next one answers and the chat
  says so.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/web`. Then open **Web** in Global Settings
and add a key for [Brave](https://api-dashboard.search.brave.com) or [Exa](https://dashboard.exa.ai), or add your own
[SearXNG](https://docs.searxng.org), which needs none.

Pages that need clicks or a sign-in go to the [Browser](../browser/README.md) plugin, if you have it.

## Follow the sources

![A search open to the pages it found](images/results.webp)

Press a search in the chat to see the pages it found, or a reading to see the pages it read.

Press a number in an answer, and **Sources** opens beside the chat at the passage behind it. With Cmd, Ctrl or Shift the
number opens the page itself. The **+** beside the **Chat** tab opens Sources too. An open source has the passage, and
buttons to open the page or show it in [Browser](../browser/README.md).

The pane has what the answers quote, what was read and not used, what you dropped, and what was found and not read.
**Drop** takes a source out, **Read it** asks for one that the agent found and skipped, and the box on top takes a link or
a search of your own. What you change there reaches the agent with your next message.

You can ask for recent pages or for certain sites in words. Agents can limit a search to the last day, week, month or
year, and to up to 10 sites.

## Choose the providers

![The providers in order, one open with its own settings](images/settings.webp)

Drag a provider by its handle, or focus the handle and use the arrow keys. A row opens to that provider's own settings,
its key and **Try a search**, which costs one search. A provider without its key is skipped.

| Provider | Price in December 2026 | Good to know |
| --- | --- | --- |
| Brave | $5 per 1,000 searches, $5 free each month | An index of its own |
| Exa | $7 per 1,000 searches, $10 free each month | Finds pages by meaning |
| SearXNG | Free, you run it | Google and others can block it for a while. Its `json` format must be on |

Exa's price is for its **Search type** Auto, which it starts with. Lite costs $4, and both deep ones $12. Each result
above 10 adds $1 per 1,000 searches.

**This month** counts searches and estimates their cost from these prices. The provider's bill is what counts.

A place below, such as a work project, can have a Web of its own (**Override here**). It replaces the one above whole,
so its searches go only to its own providers. It starts with the same settings but without the keys: add them there.

## Keep the settings in a file

![The settings file, the same as the page](images/settings-file.webp)

**Keep in a file** writes the settings to a path of yours, such as `~/my-setup/web.json`, which you can keep in Git. The
page and the file stay the same whichever you change. Keys are never in it: Roam keeps them encrypted, so each machine
needs its own. If the file can't be read, the last good settings stay in use and the page says what is wrong. Choosing
the file needs Use on This device, as Pi reads and writes it there. Give a full path that ends in `.json`.

## When something goes wrong

![A page that needs a sign-in, and a search no provider answered](images/asked.webp)

The agent goes on with the rest while a card waits for you, and gets a message once you did your part.

- **A page needs a sign-in or blocks programs.** **Open in Browser** opens it with you in control, and the
  agent reads it there once you hand back. The card needs the [Browser](../browser/README.md) plugin. Without it, or with
  **Offer Browser when a page blocks reading or needs a sign-in** off, the chat only says which page couldn't be read.
- **No provider answers.** Change the key, add a provider or search again, right in the card.

## Limits

- A page is read as the server sends it. One that builds itself in the browser can come out empty, and PDFs aren't read.
- Pages read in Browser have no number to cite.
- SearXNG has no "past week": it searches the past month.
- Pages on this machine and its network are refused unless you turn on **Read private addresses**,
  which needs Use on This device.
- Agents sometimes write only the number, `[1]`. It still opens its source, but an agent that numbers something else that
  way gets a wrong number linked.
- In a chat copied into another session, the searches no longer open to their pages.
- People who may only read a session see plain links instead of numbers.
