# Where runs work

A [routine](../README.md) works where new sessions of its place do. **Works in** gives it another folder.

## On another machine

The folder can be on this device or on any other machine that Pi knows, such as an SSH host you added under Settings,
Machines. Its runs, its check, what it watches and each run's own copy of the code are all there.

The person it runs as needs the right to use that machine. While the machine can't be reached, runs fail, and after three
the routine pauses and asks. A template doesn't carry the folder, since that is yours.

## In a sandbox

A folder on **Sandbox**, from the [Sandboxes](../../sandboxes/README.md) plugin, gives each run a new container with its own
copy of the code, so several runs can go on there at the same time without **Own copy of the code**.

Only one agent per run can work there: a routine with a command, several steps, an "only if" check or a start from what a
command prints isn't saved. Starts from GitHub work, and `gh` is asked on this device. In a place where this device is
disabled they can't look, and the routine's page says so.

## Several runs at once

A routine does one run at a time, and the next ones wait. **Runs at the same time** lets up to ten go on together, for a
routine that starts often or that agents ask a lot of.

With **Own copy of the code** each run works in a git worktree of its own, on a new branch from the last commit. Nothing it
does touches the folder you work in. Agents that change files need this to go on at the same time; those that only read, and
commands, don't.

- The worktree is beside your repository, as `shop-fix-the-links-1a2b3c4d` for `shop`, on the branch
  `fix-the-links-1a2b3c4d`. The page of the routine names the branch of each run.
- What a run commits stays on its branch. Pushing it or opening a pull request is up to the run or to you.
- A command's worktree goes when it ends, an agent's with its session: a routine keeps the last 20. A worktree with changes
  that are in no commit is never removed, and a branch only when it has no commit of its own.
- Deleting the routine leaves its worktrees where they are (`git worktree remove`).
- With **Memory**, the run that writes last wins.
