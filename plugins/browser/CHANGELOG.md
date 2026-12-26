# Changelog

## Unreleased

- A page's `confirm` or `prompt` no longer leaves everyone stuck: agents get a `dialog` tool (a new switch; the stored
  switches go to version 3) and are told when one opens, and the pane shows it to answer.
- Taking control: paste, hover, input methods and a phone's scrolling reach the page.
- The pane says when there is no page yet, when the browser closed and when agent-browser isn't installed. Opening it
  no longer starts a browser.
- A pane closed while it was still connecting no longer leaves a connection to the browser open.
- The view socket no longer carries the agents' commands, which held the text they type.
- The browser's window takes the Browser pane's shape (at least 640 wide), so the page fills the pane.
- `tab`: list, open, switch and close tabs (a new switch; the stored switches go to version 2, the ones off
  stay off).

## [0.1.0]

- Browser tools for agents over agent-browser: open, snapshot, click, fill, press, wait, read, screenshot and close,
  one browser per session, a switch per tool.
- The Browser pane: the session's browser live, opened beside the chat when an agent opens a page; Take control and
  Hand back, the agents' calls waiting meanwhile.
