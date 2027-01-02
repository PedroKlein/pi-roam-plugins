# Changelog

## Unreleased

- The live page is lighter to watch: 15 pictures a second at most, where an animated page sent over 50, and on a slow
  connection the pane skips pictures instead of falling behind. A tab in the background gets none.
- Agents read how to use the browser (refs, waiting while you drive, warnings) with its list of tools. With many plugins
  on, Pi Roam cut that text before.
- Agents can ask to copy your sign-ins for a few sites from the browser you use (`signins`, a new switch; the stored
  switches go to version 8). A card asks the device's owner and nobody else; nothing is read
  before they say yes, and their browser asks again.
- **Open in a window** in the pane, for whoever has control: the browser starts again as a window on the machine it runs
  on, at the same page and with the same sign-ins, for passkeys, certificates to pick and password managers.
- **Agents’ browser app** in This Pi's settings (owners): agent-browser's Chrome for Testing, or a Chromium browser
  installed on This device, such as Microsoft Edge. Browsers that run keep theirs until they close. A managed
  browser brings the device's policies, so a site that asks for a client certificate opens instead of hanging.
- A browser whose page doesn't answer within 30 seconds is closed, so the next call starts a new one instead of waiting
  behind it. One opened in a window stays open for the person at it.
- The pane no longer starts a browser again that closed while the pane looked at it.
- Other plugins can open a page in a session's browser for a person, who then has control (`PageOpener`). Web uses it for
  pages that need a sign-in.
- **Ask for control** while someone else drives the browser: they give it or keep it, and **Take over now** doesn't wait.
- **Show the live page to Viewers** can be turned off (a new switch, on; the stored switches go to version 7).
- With several people in a session: control is given back when the page of the person who has it goes away, another
  Editor can take over, and an agent's request for a person goes to Editors only and stays open until one of them does it
  or all say they can't.
- Each subagent has a browser of its own, chosen from a menu in the pane. The pane opens by itself when a browser starts,
  not at each page.
- **Sign out when the browser closes** can be turned off to keep sign-ins for the next browser (a new switch, on; the
  stored switches go to version 6).
- More tools for agents: `logs` and `requests` to see why a page fails, and `hover`, `select`, `scroll` and `upload`
  (new switches; the stored switches go to version 5).
- Agents can ask a person to take over with `handoff` (a new switch; the stored switches go to version 4): a card in the
  chat, and the person's note when they hand back.
- The Browser pane has the browser's tabs, address, back, forward and reload, a list of the last steps with the page's
  errors, and marks where an agent clicked. You can open a page yourself when no browser runs.
- The browser's window has its own size (Desktop, Tablet or Phone) and no longer follows the pane's shape.
- On a phone, two fingers zoom the page, and there are buttons for Tab, Esc, Enter and Paste.
- A page's `confirm` or `prompt` no longer leaves everyone stuck: agents get a `dialog` tool (a new switch; the stored
  switches go to version 3) and are told when one opens, and the pane shows it to answer.
- Taking control: paste, hover, input methods and a phone's scrolling reach the page.
- The pane says when there is no page yet, when the browser closed and when agent-browser isn't installed. Opening it
  no longer starts a browser.
- A pane closed while it was still connecting no longer leaves a connection to the browser open.
- The view socket no longer carries the agents' commands, which held the text they type.
- `tab`: list, open, switch and close tabs (a new switch; the stored switches go to version 2, the ones off
  stay off).

## [0.1.0]

- Browser tools for agents over agent-browser: open, snapshot, click, fill, press, wait, read, screenshot and close,
  one browser per session, a switch per tool.
- The Browser pane: the session's browser live, opened beside the chat when an agent opens a page; Take control and
  Hand back, the agents' calls waiting meanwhile.
