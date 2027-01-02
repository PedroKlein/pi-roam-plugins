# Tree

Go back to any message of a session, send it differently, and keep both ways. The tree shows every branch, like `/tree`
in the pi CLI.

![The tree beside the chat: three branches off the one you are on, one of them still working](images/tree.webp)

## When it helps

- **The last answer went the wrong way.** Send your message again in other words. The first try stays.
- **Two ideas for one problem.** Try one, go back, try the other, and switch between them.
- **A side question in a long chat.** Ask it on a branch, then go on where you were, without it in the context.
- **An idea that grew.** Carry a branch on as a session of its own, in its own git worktree.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/tree`.

## See the tree

Open it with the branch button in the message box, beside Send, or type `/tree` there and press Enter. **+** beside the
chat and **Open the conversation tree** in the command menu open it too.

Each row is a message someone sent the agent. The filled line is the way to where the chat stands. A branch the chat
left goes on working and says **Still working** until it is done. **Fold others** leaves only the branch you are on,
with a count where others start.

## Go back to a message

Press a message for what you can do from it:

![The menu of a message](images/menu.webp)

- **Switch to this branch** takes the chat to where that branch ended.
- **Edit and send again** starts a branch before the message and puts its words in your message box.
- **Continue after its answer** starts a branch there with an empty box.
- **Open as a new session** copies the chat up to there.
- **Compare with where I am** puts the two branches side by side.
- **Name this branch** gives it a label in the tree. An empty name takes it away.
- **Hide this branch** takes it out of the tree, with the branches that leave it.

The menu shows only what fits the message. Switch, Compare and Hide are on the messages of other branches.

Under each answer in the chat, the branch button does the same as **Continue after its answer**. Where several branches
part, arrows beside it switch between them.

A line under the message box says where a new branch starts. **×** takes you back. **Bring a summary of what I leave**
has the session's model write down what you tried and decided on the other branch, and adds that to this one. It costs
one model request.

![A message sent again, with the summary of the branch that was left](images/summary.webp)

## Find something

**Search every branch** looks through the messages, the answers to them and the names of branches, and shows the words
around what it found. The buttons below it keep to messages, answers or the branch you are on.

![Four messages found by a word in their answers](images/search.webp)

## Compare branches

**Compare with where I am** shows what each branch did after the last message they share, what came of it and what it
leaves open, with its messages, its cost and the files it wrote. **Add a branch** puts a third beside them. **Go on from
this one** takes the chat there, and **Bring its summary here** adds what was learned there to your branch.

![Two branches side by side](images/compare.webp)

The session's model writes the descriptions as soon as you open this, in one request per branch. The page keeps them
until you reload or a branch goes on. Adding a third branch has all three written again, as each leaves out what they
all share. **Bring its summary here** costs one more request.

## Hide a branch

A hidden branch is out of the tree, the search and the arrows, for everybody in the session. **Show** under the tree
lists the hidden ones, and **Bring back** returns one. The chat of a hidden branch stays stored, as Pi Roam can't delete
a branch.

![A hidden branch under the tree](images/hidden.webp)

## Open as a new session

Branches of a session share its folder, so two of them that change files get in each other's way. **Give it its own
worktree** makes one for the new session, on a new git branch from the last commit. Changes you haven't committed stay
behind. Without it the new session works in the same folder. The tick shows only in a git repository.

If the chat can't be copied, the form says why and no session or worktree is left behind. The copy of a private session
is private too.

![Opening a branch as a new session with its own worktree](images/session.webp)

The worktree goes beside the repository, as `shop-index-the-expiry-column` for `shop`. In a bare clone it goes beside
the other worktrees. Removing it is up to you (`git worktree remove`).

## With several people

The chat is one for everybody in the session, so switching a branch switches it for all of them. Someone who may
only view the session sees the tree without the menus.

## On a phone

<img src="./images/phone.webp" alt="The tree on a phone" width="300">

## Limits

- Files don't go back with the chat. After a switch they are as the last branch left them.
- **Edit and send again** takes the words of a message, not its pictures.
- **Compare** counts the files the agent wrote with its `edit` and `write` tools, not those a command changed, and
  leaves out what subagents cost.
- For a summary or a comparison the model reads at most the last 60,000 characters of a branch.
- The session's cost figures count the branch you are on, not the ones you left.
- A new branch without a message goes from the tree once you leave it.
