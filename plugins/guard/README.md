# Guard

Agents in Pi Roam run commands without asking. Guard makes the risky ones wait: a card in the session and in the Inbox
shows the whole command, marks what is risky in it, and says what could be lost.

- **Allow once** runs this command.
- **Allow in this session** also lets the session's agents do the same kind of thing for a while: an hour, a day, or
  until you take it back. What is allowed stands under the message box, with who gave it, until when, and Take back.
- **Deny** stops it. Write what the agent should do instead and it reads that and goes on.

It watches `bash`, the agents' terminals (`open` and `send`) and, for secret files, `read`, `write` and `edit`. Commands
inside scripts and subagents wait too.

## Rules

Guard is made once in Global and covers every session. Its Settings list the rules, each **Ask**, **Block** or **Off**,
with a field to try a command. You can add your own: `terraform destroy`, or `kubectl * --context prod`.

| Rule | At first |
| --- | --- |
| Force push, Git rewrite | Ask |
| Recursive delete, administrator commands, open permissions, stop processes | Ask |
| Write to disks | Block |
| SQL deletes, publish a package, run a script from the web | Ask |
| Secret files (`.env`, `*.pem`, `*.key`, `auth.json`; examples and `.pub` files pass) | Block |

A place can have its own rules with **Override here**. The nearest Guard counts alone. Only people change the
rules; an agent needs Admin at the place to move the Guard or switch it off.

## With several people

- Only Editors are asked, since others may not use the machine themselves. **Who may allow a command** in the Settings
  also lets Participants. Everyone else sees under the message box that a command waits, and for what.
- The card says whose message the agent is working on when it isn't yours. A subagent's command names the subagent
  instead.
- Whoever allowed something can take it back, and an Editor can take back anyone's.

## What it does not catch

Guard catches mistakes. It is not a sandbox, and an agent set on getting around it can:

- It reads the command, not what the command runs: `npm run clean`, `python -c`, or a script the agent wrote.
- It expands nothing: `X=rm; $X -rf dist` passes.
- `grep -r KEY .` reads `.env` without naming it.
- In a terminal it knows only what agents typed. Up and Enter runs an old line unseen, a half-typed line is forgotten
  when the session's worker restarts, and a window typed into by name and by number counts as two.
