# Guard

Agents in Pi Roam run commands without asking. Guard makes the risky ones wait until you allow or deny them.

![A force push waits: the whole command, the risky parts marked, and what could be lost](images/card.webp)

## When it helps

- **Agents that work alone.** Let them run for hours and still be asked before `git push --force` or `rm -rf`.
- **A machine with something to lose.** Production credentials, a local database, uncommitted work of your own.
- **Secret files.** `.env`, keys and `auth.json` are blocked from the start, also for the agent's file tools.
- **One stricter project.** Block `terraform destroy` where the infrastructure lives, and leave the rest alone.

Guard catches mistakes. It is not a sandbox: see [what it does not catch](#what-it-does-not-catch).

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/guard`. It needs Pi Roam 1.12 or later.

## Answer

The card shows the whole command, marks what is risky in it, and says what could be lost.

- **Allow once** runs this command.
- **Allow in this session** also lets the session's agents do the same kind of thing for a while: from 15 minutes to a
  week, or until you take it back.
- **Deny** stops it. Write what the agent should do instead and it reads that and goes on.

![Denying a delete, with what to do instead](images/deny.webp)

What is allowed stands under the message box, with who gave it, until when, and **Take back**.

![What this session may do without asking, and until when](images/allowed.webp)

Commands of all your sessions wait together in the Inbox, on a phone too.

![Commands of three projects in the Inbox](images/inbox.webp)

<img src="./images/phone.webp" alt="The card on a phone" width="300">

## Rules

Guard is made once in Global and covers every session. Its Settings list the rules, each **Ask**, **Block** or **Off**,
with a field to try a command. You can add your own: `terraform destroy`, or `kubectl * --context prod`.

![The rules in Settings, trying a command](images/rules.webp)

| Rule | At first |
| --- | --- |
| Force push, Git rewrite | Ask |
| Recursive delete, administrator commands, open permissions, stop processes | Ask |
| Write to disks | Block |
| SQL deletes, publish a package, run a script from the web | Ask |
| Secret files (`.env`, `*.pem`, `*.key`, `auth.json`; examples and `.pub` files pass) | Block |

A place can have its own rules with **Override here**. The nearest Guard counts alone. Only people change the
rules; an agent needs Admin at the place to move the Guard or switch it off.

It watches `bash`, the agents' terminals (`open` and `send`) and, for secret files, `read`, `write` and `edit`. Commands
inside scripts and subagents wait too.

## With several people

- Only Editors are asked, since others may not use the machine themselves. **Who may allow a command** in the Settings
  also lets Participants. Everyone else sees under the message box that a command waits, and for what.
- The card says whose message the agent is working on when it isn't yours. A subagent's command names the subagent
  instead.
- Whoever allowed something can take it back, and an Editor can take back anyone's.

## What it does not catch

An agent set on getting around Guard can:

- It reads the command, not what the command runs: `npm run clean`, `python -c`, or a script the agent wrote.
- It expands nothing: `X=rm; $X -rf dist` passes.
- `grep -r KEY .` reads `.env` without naming it.
- In a terminal it knows only what agents typed. Up and Enter runs an old line unseen, a half-typed line is forgotten
  when the session's worker restarts, and a window typed into by name and by number counts as two.
