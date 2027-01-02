# Changelog

## [Unreleased]

- A routine is a place whose runs start by themselves: on days of the week, on a day of the month, every so often or
  once, or when someone presses Run now.
- An agent drafts a routine from a sentence, on a card where a person changes it, turns it on or tries it once. One can
  be built by hand too.
- Each routine says what its runs may use. By default they only read files. Banned commands stay banned in scripts and
  subagents.
- Limits on time, cost and failures in a row. A routine that pauses itself asks in the Inbox what to do.
- Templates: a routine without your place and values, as a file. Six come with the plugin; make your own from a routine,
  keep them, share them and import them.
- Blanks: what differs from use to use is filled in once, or asked for at each Run now.
- A routine can run a command instead of an agent, without a model and at no cost.
- Several steps in one run: agents, commands and approvals, one after the other. A step can send the work back to an
  earlier one, and an approval waits for you in the Inbox.
- What came out goes to the Inbox or to a session: when there is something to say, always, or only after a failure.
- Agents can start a routine that allows it, with values, and hear how it ended. They are told which ones they may start.
- Agents draft from a template when one fits. Yours are only for you until you tick "Agents may use it".
- Other plugins can bring templates.
- Up to ten starts for one routine, and a model of its own.
- Several runs at the same time, up to ten, and a git worktree of its own for each run.
- A folder of its own for a routine, on this device or another machine that Pi knows.
- A folder in a sandbox of the Sandboxes plugin: each run of an agent gets a new container.
- A check, a command that runs before each start: without output there is no run and no cost.
- A routine can start when something happens in Pi: an agent answers, a session fails, an agent waits for a person, or
  another routine ends.
- A routine can start for something new on GitHub, or for each new line that a command prints.
- A memory, off by default: a note from one run to the next.
- A session can wake itself up later. A line under the message box says when, and moves or stops it.
- Other plugins can add what starts a routine and what it does.
- Only an Editor of a place makes routines there. A Participant could, once another plugin let them make anything.
- Routines that would start each other in a circle are refused, whichever of their starts does it.
- Agents change a routine with only what changes: the rest stays as it is.
- A routine's page says what this month's runs cost, or what those cost that it still keeps.
- An agent reads all that its tools for routines say.
