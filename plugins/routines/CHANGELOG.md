# Changelog

## [Unreleased]

- A routine is a place whose runs start by themselves: on days of the week, on a day of the month, every so often or
  once, or when someone presses Run now.
- An agent drafts a routine from a sentence, on a card where a person changes it, turns it on or tries it once. One can
  be built by hand too.
- Each routine says what its runs may use. By default they only read files. Banned commands stay banned in scripts and
  subagents.
- Limits on time, cost and failures in a row. A routine that pauses itself asks in the Inbox what to do.
- A check, a command that runs before each start: without output there is no run and no cost.
- A routine can start when something happens in Pi: an agent answers, a session fails, an agent waits for a person, or
  another routine ends.
- A memory, off by default: a note from one run to the next.
- A session can wake itself up later. A line under the message box says when, and moves or stops it.
- Other plugins can add what starts a routine and what it does.
