# Browser

A headless browser for agents. Each session gets a browser of its own, kept between calls, on the machine the
session works on. The work is done by [agent-browser](https://github.com/vercel-labs/agent-browser); this plugin gives
it to agents as tools, with a switch per tool.

## Needs

`agent-browser` on the session's machine (`npm i -g agent-browser && agent-browser install`). Only This device for
now.

## Tools

`pedroklein__browser__tools__<name>`, behind code mode:

| Tool | Does |
| --- | --- |
| `open` | Opens a URL (starts the browser when needed). |
| `snapshot` | The page's accessibility tree, with a ref (`@e1`) per element. |
| `click`, `fill`, `press` | Act on a ref or a CSS selector; press a key. |
| `wait` | Until a text shows, an element is there, or some milliseconds passed. |
| `read` | The page's text as Markdown. |
| `screenshot` | A PNG in the session's uploads folder, answered as an image the agent can look at. |
| `close` | Closes the session's browser. It also closes itself after an hour without use. |

The session's browser is agent-browser's session `pi-<session id>`, so you can look at it yourself:
`agent-browser --session pi-<session id> screenshot`.

## Settings

**Browser** in Global's agent tools: a switch per tool, and whether agents may change the switches. Override it in
any place below.

## Develop

`test/tools.test.ts` runs the tools through an agent on a fake model against the real `agent-browser`, and is skipped
when it isn't installed.
