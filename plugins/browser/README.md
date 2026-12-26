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
| `hover`, `select`, `scroll` | Hover for menus and hints, choose from a `<select>`, scroll to an element or by pixels. |
| `upload` | Puts files into a file input: only those in the session's folder or its uploads folder. |
| `logs` | The page's uncaught errors and its console. |
| `requests` | The page's network requests with their status, without headers or bodies. |
| `wait` | Until a text shows, an element is there, or some milliseconds passed. |
| `read` | The page's text as Markdown. |
| `screenshot` | A PNG in the session's uploads folder, answered as an image the agent can look at. |
| `tab` | List tabs, open a new one, switch to one, close one; the other tools and the pane follow the active tab. |
| `dialog` | Reads or answers the dialog that blocks a page (`confirm`, `prompt`). |
| `handoff` | Asks a person to do something in the browser (sign in, confirm), without waiting for them. |
| `close` | Closes the session's browser. It also closes itself after an hour without use. |

The session's browser is agent-browser's session `pi-<session id>`, so you can look at it yourself:
`agent-browser --session pi-<session id> screenshot`.

## The Browser pane

A session's **Browser** pane (its "+" menu) shows the session's browser live, and opens by itself beside the chat
when an agent opens a page. From the top it has the tabs, the address with back, forward and reload, the page, who is
using it, and the last steps taken: the pages opened, what was clicked or filled (never what was typed) and the page's
errors. Anyone present in the session can watch.

**Take control** (it needs Use on This device) lets your mouse, wheel and keys reach the page, and the tabs, the
address and its buttons work, while the agents' browser calls wait; **Hand back**, or closing the pane, lets them go
on. When no browser runs you can open a page without it. A dialog that blocks the page shows over it, to answer without
taking control (it needs Use too).

When an agent needs a person, a card in the chat says what for. **Take control** there opens the pane; when you hand
back, your **Note for the agent** comes to the conversation as a message and the agent goes on. **Can't do this now**
tells it so. The request also shows in the Inbox and survives a restart.

The window has a size of its own, whatever the pane's shape: Desktop (1280 × 800), Tablet (820 × 1180) or Phone
(390 × 844), from the menu beside the address. Only the size changes: the browser doesn't say that it is a phone.

On a phone the page starts at a readable size: two fingers zoom and move it. While you have control one finger scrolls
the page and a tap clicks, and a row of buttons has Tab, Esc, Enter and Paste.

The pane gets the picture from agent-browser's stream (`agent-browser stream status`), which only accepts local
connections, so the plugin's server relays the picture, never the agents' commands, over its own socket
(`/x/pedroklein.browser/view/<session>`), signed in once per connection.

## Settings

**Browser** in Global's agent tools: a switch per tool, and whether agents may change the switches. Override it in
any place below.

## Develop

`test/tools.test.ts` runs the tools through an agent on a fake model against the real `agent-browser` (and checks that
they wait while a person has control); `test/pane-page.test.ts` has such an agent open a page and a tab in a real
session and checks that the watching page's Browser pane opens by itself, live, and is skipped when it isn't installed.
`test/driving.test.ts` drives a page by hand, and `test/controls.test.ts` uses the browser's own controls, and
`test/hand-off.test.ts` hands it to a person and back. Try the pane in a lab Pi (`scripts/lab.sh`).
