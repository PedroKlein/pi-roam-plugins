# Changelog

## [0.2.0]

- Search finds answers too, shows the words around what it found, and can keep to messages, answers or this branch.
- **Compare with where I am** puts two or three branches side by side: what each did, what came of it, what is still
  open, its messages, its cost and the files it wrote. It costs one model request per branch.
- **Hide this branch** takes a branch out of the tree and keeps its chat. The list under the tree brings it back.

## [0.1.1]

- **Open as a new session** works for long chats. Above about 1 MB it said "the link closed" and left an empty session
  behind.
- If the copy fails, the new session and its worktree are removed again.
- The form says so when you may not start sessions in the project, instead of a button that does nothing.
- The copy of a private session is private too. It took what Session defaults say, so people in the project could read it.

## [0.1.0]

- A tab beside the chat shows every message of every branch, with search, names and a fold for the branches I am not on.
- It opens from a button beside Send, `/tree` in the message box, the **+** beside the chat and the command menu.
- From any message I can edit and send it again, continue after its answer, or open the chat up to there as a new
  session, with a git worktree of its own if I want one.
- A button under each answer starts a branch there, and arrows switch between the branches that part there.
- A new branch can take a summary of the one I leave.
