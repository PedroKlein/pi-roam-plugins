# Changelog

## [Unreleased]

- A session can be a coordinator: it starts threads, sessions of their own beside it, and gets a report when each one's
  run ends.
- A thread works in a new worktree of the repo it is given, or in a folder. Four can work at once.
- Threads start where the sessions of their place do, such as in its sandbox. Given a repo or a folder, they ran on This device.
- The Threads tab beside the chat shows what waits, works and is done. Questions can be answered there.
- Threads that failed or were stopped now show under **Needs attention**, with those that ask something, not under Done.
- **Done** can be folded, and stays folded.
- Finished threads are archived, by the coordinator after it checked their work or by you. When related work comes, the
  coordinator brings one back instead of starting a new one.
- A place has one coordinator. It is on top of its place in the sidebar and has an icon of its own. An archived one comes back
  with the next message to it. Second ones from before keep working.
- When its chat gets too long, a coordinator's summary keeps wishes, decisions and open questions, with the real list of its
  threads. On models that hold more, that starts near 400,000 tokens.
- The dialog for a new coordinator shows whether it will be Private where sessions are so by default, and unticking it counts.
- A coordinator saves decisions in the place's memory when people make them.
- **Let it report** makes a session you started yourself one of its threads.
- With the Places plugin, a Workstream's message box can go to its coordinator, and its page lists the threads.
- A coordinator can write to the coordinator of another place. A person sees the message on a card first, can change it and
  sends it or not. One answer comes back by itself.
