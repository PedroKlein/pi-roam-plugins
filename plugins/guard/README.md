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

- **Allow once** runs this command. The next one like it asks again.
- **Allow in this session** also allows every command of the same rule for a while: after one `rm -rf`, any recursive
  delete by any agent of the session. It ends after an hour, unless you choose another end: 15 minutes, up to a week, or
  when you take it back.
- **Deny** stops it. Write what the agent should do instead and it reads that and goes on.

![Denying a delete, with what to do instead](images/deny.webp)

What is allowed stands under the message box, with who gave it, until when, and **Take back**.

![What this session may do without asking, and until when](images/allowed.webp)

Commands of all your sessions wait together in the Inbox, on a phone too.

![Commands of three projects in the Inbox](images/inbox.webp)

<img src="./images/phone.webp" alt="The card on a phone" width="300">

## Rules

One Guard in Global covers every session. Open it in Pi's settings: each rule is set to **Ask**, **Block** or **Off**,
and **Try a command** shows what Guard would do with one. When you have allowed everything a rule asked this month, five
times or more, its row suggests **Off**.

![The rules in Settings, trying a command](images/rules.webp)

| Rule | At first |
| --- | --- |
| Force push, Git rewrite (`rebase`, `reset --hard`, `clean -f`, `branch -D`) | Ask |
| Recursive delete, Administrator commands, Open permissions, Stop processes and services | Ask |
| Write to disks | Block |
| SQL deletes, Publish a package, Run a script from the web | Ask |
| Secret files | Block |

**Add a rule** makes your own, which asks at first. It is what the command starts with, and `*` stands for anything:
`terraform destroy`, or `kubectl * --context prod`. Your own rules look at commands, not at the files an agent opens.

**Secret files** goes by the file's name: `.env` and `.env.*`, `.dev.vars`, `*.pem`, `*.key`, `auth.json`,
`mcp-auth.json`, `credentials.json`, `service-account*.json` and SSH keys such as `id_ed25519`. Examples, `.env.test`,
`.env.template` and `.pub` files pass. Other files with secrets in them pass too, such as `~/.aws/credentials` and
`.npmrc`.

A place can have its own rules with **Override here**. The nearest Guard counts alone, so what Global blocks runs there
if that Guard doesn't block it too. Only people change the rules. An agent needs Admin at the place to move the Guard,
switch it off, or put one of its own there.

Guard watches `bash`, the agents' terminals (`open` and `send`) and, for secret files, `read`, `write` and `edit`. It
does so for subagents too, and when an agent calls these tools from a script. It sees through `&&`, pipes, `sudo`,
`bash -c`, `xargs` and `ssh host "…"`. A risky command longer than 20,000 characters is refused without asking.

## With several people

- Only Editors are asked, since others may not use the machine themselves. **Who may allow a command** in the Settings
  also lets Participants. Everyone else sees under the message box that a command waits, and for what.
- The card says whose message the agent is working on when it isn't yours. A subagent's command names the subagent
  instead.
- Whoever allowed something can take it back, and an Editor can take back anyone's.

## What it does not catch

Guard catches mistakes. It does not stop an agent that is set on getting around it:

- It reads the command, not what the command runs: `npm run clean`, `python -c`, or a script file the agent wrote.
- It doesn't look inside `docker exec` or `kubectl exec`.
- It expands nothing: `X=rm; $X -rf dist` passes, and so does `cat .e*`.
- `grep -r KEY .` reads `.env` without naming it. So does copying or packing the whole folder.
- It knows no other tools: what an agent does with those of another plugin or an MCP server never waits here.
- It doesn't check what you saved yourself: a [Terminal](../terminal/README.md) app, also when an agent starts it, or the
  command of a [routine](../routines/README.md).
- In a terminal it knows only what agents typed. Up and Enter runs an old line unseen, a half-typed line is forgotten
  when the session's worker restarts, and a window typed into by name and by number counts as two.
