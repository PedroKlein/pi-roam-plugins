# Pull requests

Shows your own pull requests in one list, sends what fails back to the session that opened them, and cleans up after
the merge.

![The list: one pull request with two failed checks, one that is ready to merge, one with comments, and two that were merged](images/list.webp)

## When it helps

- **A check fails after the agent was done.** One press sends it to the session that wrote the change, which still knows
  why it did what it did.
- **Several sessions, each with a pull request.** You see which one needs you, without opening GitHub for each.
- **Old worktrees.** Merged work leaves a session, a folder and a branch behind. One press takes all three away.

It lists only what you opened. For a review of someone else's pull request, use [Findings](../findings/README.md).

## Before you start

It uses GitHub's command line tool. [Install `gh`](https://cli.github.com) and sign in with `gh auth login`. Each GitHub
that `gh` is signed in to is asked, a company's own one too.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/pull-requests`.

## Use it

**Pull requests** in the sidebar opens the list. The number beside it says how many need you.

| It says | What you can do |
| --- | --- |
| 2 checks failed, or Conflicts with main | **Have Pi fix it** asks the session that opened it. |
| 3 open comments | **Go through them** asks the session to judge each one. With [Findings](../findings/README.md), you then choose what to fix, answer or leave. |
| Ready to merge | **Merge** merges the commit you see, the way the repository prefers. If someone pushed since, GitHub refuses. |
| Checks running, Draft, Waits for a review | Nothing. |

The title opens the session, and the line below it opens GitHub.

### In the session

A session that opened a pull request has a line under its message box. Press it for the failed checks and the comments.

![A session with the line under its message box, and the checks and comments beside the chat](images/session.webp)

**Let Pi fix failed checks by itself** is off at first. When you switch it on, Pi goes back to work as soon as all checks
have ended and one failed. After two tries in a row it stops, and the pull request needs you again.

### Clean up

**Clean up** lists the merged pull requests whose sessions are still open.

![The clean-up dialog: one worktree goes, another is kept because of changes that nobody committed](images/clean-up.webp)

The session goes to the Archive, where you can bring it back. Its worktree and local branch are removed for good, with
the files there that git ignores, such as `node_modules` or a local `.env`.

It keeps the session and the folder when

- something there isn't committed, or was committed after the merge,
- the session works now, or has another open pull request,
- another session works in the same folder,
- the folder isn't on the device Pi runs on, such as in a [sandbox](../sandboxes/README.md).

A clone of its own is never removed, only a linked worktree.

## How it finds the session

When an agent runs `gh pr create`, the plugin keeps the address it prints. For pull requests made another way it compares
branches: opening the list looks at the folders of your 60 last used sessions. A pull request without a session is listed
too, with no button to fix it.

## What it asks GitHub

One request every minute while a page of Pi is open, and while a pull request from a session is. With Pi's fixes
switched on, that also works with no page open.

## Limits

- Only the owner of this Pi sees the list, because `gh` is signed in as them.
- It knows your 50 open and 20 merged pull requests that changed last.
- It sees at most 50 checks and 50 review threads of each.
- The agent reads the logs of failed checks with `gh run view`. Of a check that isn't GitHub Actions it gets the name and
  the address.
