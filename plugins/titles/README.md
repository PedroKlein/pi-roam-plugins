# Titles

Gives each session a short written title instead of its first message, and keeps that title in sight above the chat.

![A session titled “Fix double charge at checkout”, in the sidebar and above the chat](images/title.webp)

## When it helps

- **Finding a session again.** “hey, can you look at why the c…” becomes “Fix double charge at checkout”.
- **Knowing where you are.** Pi names the open session only while the sidebar is closed. With this plugin the title is
  always there.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/titles`.

## Use it

There is nothing to set. Pi names a session by its first message as before, and a moment later the title takes its
place, usually three to six words in the language you write. When the conversation says too little yet (“hi”), the
plugin tries again after the next answer.

A name you or an agent chose stays. To change a title, rename the session: double-click it in the sidebar.

A session you started before installing the plugin gets its title the next time its agent works, if it still has its
first message as its name.

## How it works

The session's own model gets one small request with the start of the conversation, at most 6,000 characters, and another
one after each answer until there is a title. The requests and their answers stay out of the conversation. What they
cost counts in the session's figures.

## Limits

- The title doesn't follow a conversation that moves to another subject.
- In a browser the title shares the row of the session's tabs. With a second pane open the tabs move one row down. The
  desktop app has a bar of its own for the title.
