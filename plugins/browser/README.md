# Browser

A browser for agents, which you can watch and take over. Each session gets a headless browser of its own, and so does
each of its subagents, kept between calls, on the machine the session works on.

![An agent reads the orders page of a shop, live beside the chat](images/pane.webp)

## When it helps

- **Checking its own work.** The agent opens the page it just changed, clicks through it and reads the console errors.
- **A bug you can only see.** It takes a screenshot, reads the console and looks at failed requests. You can switch
  the window to a phone's size meanwhile.
- **Sites without an API.** Export a report or fill in a form while you watch.
- **Sign-ins and codes.** The agent stops and asks you. You sign in yourself in the pane and hand the browser back.

The work is done by [agent-browser](https://github.com/vercel-labs/agent-browser); this plugin gives it to agents as
tools, with a switch per tool.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/browser`. It needs `agent-browser` on the session's machine:

```sh
npm i -g agent-browser && agent-browser install
```

It works for sessions on This device only, for now.

## Watch it

A session's **Browser** pane (its "+" menu) shows the session's browser live, and opens by itself beside the chat
when an agent starts one. From the top it has the tabs, the address with back, forward and reload, the page, who is
using it, and the last steps taken: the pages opened, what was clicked or filled (never what was typed) and the page's
errors. Anyone present in the session can watch, unless it is hidden from Viewers (see Settings).

## Take over

**Take control** (it needs Use on This device) lets your mouse, wheel and keys reach the page, and the tabs, the
address and its buttons work, while the agents' browser calls wait; **Hand back**, or closing the pane, lets them go
on. If your page goes away, control is given back 10 seconds later. While someone else has control, **Ask for control**
asks them: they give it to you or keep it, and **Take over now** takes it without waiting for their answer.

**Open in a window** (beside the address, while you have control) starts the browser again as a window on the machine
it runs on, at the same page and with the same cookies and storage; its other tabs are left behind. Use it for what a
picture of the page can't do: a passkey or Touch ID, a certificate to pick, pasting from your password manager. The
window stays until the browser closes, or 8 hours after its last use from Pi. The pane keeps showing it, except while the
window is minimized: then the picture stops until you bring it back.

When no browser runs you can open a page without taking control. A dialog that blocks the page shows over it, to answer without
taking control (it needs Use too).

![A page that asks before it refunds, answered from the pane](images/dialog.webp)

## When an agent needs you

A card in the chat says what for. **Take control** there opens the pane; when you hand
back, your **Note for the agent** comes to the conversation as a message and the agent goes on. **Can't do this now**
tells it so. Only people who may take control are asked (Editors), and the request stays open until one of them does it or
all of them say they can't. The request also shows in the Inbox and survives a restart.

![The agent asks you to sign in](images/needs-you.webp)

![You have control; your note goes back with the browser](images/control.webp)

## Your sign-ins, copied

An agent that needs to be signed in to a site can ask to copy your sign-ins for it from the browser you use
(`signins`). Only This device's owner is asked, as it is their browser: a card in the chat names the sites, and nothing
is read until they say **Yes**. Then the plugin adds the cookies your browser would send to those sites to the agent's
browser, also those of the domains above them (`example.com` for `vault.example.com`). It has to list all your cookies to
find them, and drops the others at once.
The agent learns how many were copied, never what they are.

Your browser has to let itself be reached: turn on remote debugging at `edge://inspect/#remote-debugging` in Edge or
`chrome://inspect/#remote-debugging` in Chrome (any browser built on Chromium works). It then asks you again each time
the plugin connects. While the switch is on, any program on the machine can ask your browser for that, so turn it off
when you don't need it. A browser started with `--remote-debugging-port` on another port than 9222 is reached by
setting `PI_BROWSER_DEBUG_PORT` for Pi.

The copied cookies stay in the agent's browser like its own: gone when it closes, unless **Sign out when the browser
closes** is off. Some sites tie a sign-in to the browser it was made in and won't take a copy: sign in by hand then.

## When a page Web can't read needs you

With the [Web](../web/README.md) plugin, an agent that meets a page behind a sign-in asks you in the chat. **Open in
Browser** opens the page here with you in control. Sign in and hand the browser back, and the agent reads the page.
**Show in Browser** in Web's Sources pane opens a source the same way. Both need Use on This device, and neither takes
control from someone else who has it.

## Subagents

In a session with subagents the pane has a menu on top to choose whose browser it shows. It opens at a browser when that
one starts, and stays on the one you chose after that.

![The pane shows the browser of the subagent Stock](images/subagent.webp)

## Window size and phones

The window has a size of its own, whatever the pane's shape: Desktop (1280 × 800), Tablet (820 × 1180) or Phone
(390 × 844), from the menu beside the address. Only the size changes: the browser doesn't say that it is a phone.

On a phone the page starts at a readable size: two fingers zoom and move it. While you have control one finger scrolls
the page and a tap clicks, and a row of buttons has Tab, Esc, Enter and Paste.

The pane gets the picture from agent-browser's stream (`agent-browser stream status`), which only accepts local
connections, so the plugin's server relays the picture, never the agents' commands, over its own socket
(`/x/pedroklein.browser/view/<session>/<conversation>`), signed in once per connection.

## Settings

**Browser** in Global's agent tools: a switch per tool, and whether agents may change the switches. Override it in
any place below.

**Sign out when the browser closes** is on. Turn it off and the next browser in a place under the same switches starts
with the cookies and local storage of the last one that closed. Before you do:

- They are kept unencrypted on this device, in `~/.agent-browser/sessions/`, unless you set
  `AGENT_BROWSER_ENCRYPTION_KEY`.
- Every agent under those switches is signed in as you. Override the switches in one place to keep its sign-ins apart.
- Subagents and sessions that browse at the same time each save their own, and the last to close wins.

Turn it on again and nothing more is saved; what was kept is deleted when the next browser starts there. Only people have
this switch, not the agents' tools.

**Agents’ browser app**, in Global's Settings under This Pi (owners only), is the browser the agents' browsers run:
agent-browser's own Chrome for Testing, or a Chromium browser installed on This device (Microsoft Edge, Google Chrome,
Brave, Chromium, Vivaldi). It stays headless either way. Choose a browser your company manages when sites need its
policies: one that picks a client certificate by itself opens such a site, where Chrome for Testing waits on a question
no one can see. A browser that runs keeps its app until it closes; the next one starts in the new app.

A page that doesn't answer within 30 seconds closes its browser, so the agent's next call starts a new one rather than
wait behind it. While you use a browser opened in a window it stays open, as the page may wait for you there.

**Show the live page to Viewers** is on. Turn it off and people who may only watch the session no longer get the picture;
an open pane stops within 5 seconds. They still see the list of steps. What the agent puts in the conversation, its
screenshots too, stays visible to everyone there. Only people have this switch.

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
| `signins` | Asks the device's owner to copy their sign-ins for some sites from the browser they use, without waiting for them. |
| `close` | Closes the agent's browser. It also closes itself after an hour without use, a window after 8. |

The main agent's browser is agent-browser's session `pi-<session id>`, so you can look at it yourself:
`agent-browser --session pi-<session id> screenshot`. A subagent's is `pi-<session id>-<its conversation's number>`. Each
is a Chrome of its own with that Chrome's memory, until it is closed or an hour goes by without use, and none sees the
sign-ins of another.

## Develop

`test/tools.test.ts` runs the tools through an agent on a fake model against the real `agent-browser` (and checks that
they wait while a person has control); `test/pane-page.test.ts` has such an agent open a page and a tab in a real
session and checks that the watching page's Browser pane opens by itself, live, and is skipped when it isn't installed.
`test/driving.test.ts` drives a page by hand, `test/controls.test.ts` uses the browser's own controls,
`test/hand-off.test.ts` hands it to a person and back, `test/sign-ins.test.ts` copies sign-ins from a stand-in for your
browser only after its owner's yes, and `test/subagents.test.ts` has a subagent browse beside the
main agent. Try the pane in a lab Pi (`scripts/lab.sh`).
