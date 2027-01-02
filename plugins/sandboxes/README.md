# Sandboxes

A session in a sandbox works in a container of its own, on a copy of your code. The agent can install, delete and break
what it wants there. Your folder stays as it is until you bring the work back, as a branch.

![A session in a sandbox: beside the chat, the one commit only the sandbox has, and Bring back](images/sandbox.webp)

## When it helps

- **Let an agent run free.** Its commands can't change your files, and none of your sign-ins or keys are there unless they
  are in what is copied. It is a fence against mistakes: see [what keeps the agent in](#what-keeps-the-agent-in).
- **Several sessions on one repo.** Each has its own copy, its own ports and its own installed packages.
- **A clean machine.** The code runs on the image you choose, not on what your computer happens to have.

For a quick question about your code, a normal session starts faster.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/sandboxes`. It needs no other plugin.

It does need [Docker](https://docs.docker.com/get-started/get-docker/) on the device Pi runs on: Docker Desktop, OrbStack
and Colima all work, as long as `docker ps` does in your terminal.

## Start a session in one

1. Open a project and press **Change folder**.
2. Choose **Sandbox** under Other machines.
3. Type or browse to the folder of your code, or choose **Scratch folder** to start empty.

![Choosing the folder /tmp/webshop on the machine Sandbox](images/pick.webp)

The first message makes the container and copies the code. The very first time, Docker also has to get the image, which
can take minutes. The Sandbox tab says so.

The copy is of the whole Git repository, also when you picked a folder inside it: your branches with their history, and
the changes you haven't committed. New files come too, **also an `.env` that git doesn't ignore**. Files git ignores stay
out, unless you name them in the [settings](#settings).

In a workstream of the [Places](../places/README.md) plugin it is one press: pick the sandbox under **Runs on**, below the
message box.

To start every session of a place this way, choose the same in its settings, under **Session defaults**.

In a project, the row marked **Current** at the top of the list is still your own folder on This device.

## Bring the work back

The button with the sandbox's name, under the message box, opens a tab with what only the sandbox has. **Bring back** puts
it on a new branch in your folder, named after the session, such as `sandbox/round-the-basket-total`. It changes no file
you have open and doesn't switch branches. What the agent didn't commit comes along as one more commit.

<img src="./images/brought.webp" alt="After Bring back: the name of the branch in your folder" width="420">

Changes you hadn't committed yourself stay out of it, as your folder has them already. If the agent worked on the same
file, or committed yours with its own, the branch has them too: commit or stash your own before you switch to it.

Read the branch before you run anything from it. Out of the sandbox, its code runs with your files and keys again.

Bring back again later, and the new commits go on the same branch. They get a branch with a new name if you changed that
one in the meantime, if you are on it, or if the agent rewrote commits you already have.

The tab works on a phone too:

<img src="./images/phone.webp" alt="The Sandbox tab on a phone" width="300">

## When it stops

After 30 minutes without work the container is thrown away. The files in `/work` and in the home folder `/root` stay, and
the next message starts it again with them. Programs that were running are gone, and so is what was installed anywhere
else: put that in the setup script. An open terminal keeps a sandbox running.

When a session is deleted, its files stay for a week. A copy of its last state is also kept in your repository when it
stops, so you can still get it after that. Pi never deletes these copies:

```sh
git for-each-ref refs/sandbox/kept
git branch rescued refs/sandbox/kept/<session>   # a branch of it
git update-ref -d refs/sandbox/kept/<session>    # or delete it
```

## Settings

Open **Sandbox** in Pi's settings. You can add more sandboxes, in any place, for example one for each kind of project.

![The settings: image, setup, files to copy, limits, and where the code comes from](images/settings.webp)

| Setting | What it is for |
| --- | --- |
| Image | Any Linux image with a shell and git in it, for Intel or ARM. At first `node:24`. |
| Setup | A script that installs what is missing. It runs once, and every new session starts from the result. |
| Start | A script that runs each time a sandbox starts, in the folder of the code, for what has to be running. |
| Also copy | Files git ignores that the code needs, such as `.env.test`. The agent can read them. |
| Limits | CPUs and memory of each session, and after how many quiet minutes it stops. At first 2 CPUs, 4 GB and 30 minutes. |
| Code | Whether sessions may start on a copy of a folder of This device, whether their work comes back by itself each time they stop, and whether people without access to This device may do both. At first only the copy. |
| Runs on | This device, or [another computer](#on-another-computer). |

**Try it** gets the image, runs **Setup** and shows what went wrong, before you save. It doesn't run **Start**. A change
is for new sessions: those you have keep what they started with.

### One with a database

Make a second sandbox, say "With Postgres", and pick it for the sessions that need one. **Setup** installs it:

```sh
apt-get update && apt-get install -y postgresql
```

**Start** has it running before the agent begins:

```sh
service postgresql start
su postgres -c "createuser --superuser root && createdb root"
psql -c "alter role root password 'root'"
```

`psql` then works as it is, and an app connects to `postgres://root:root@localhost/root`.

Each session then has a database of its own, which begins empty each time the sandbox starts. To keep one, have Postgres
store it below `/work`, next to the code.

### A place where every session has to use one

A default can be changed for a single session. To rule that out, choose the sandbox under **Session defaults** of the
place, then **Disable here** on This device. Other choices are refused, and a session whose sandbox can't start can't
run anything. Editors of the place can enable This device again.

Copying a folder and bringing work back need access to This device. For such a place, switch on **People without access
to This device may copy its folders and bring work back too** in the sandbox's settings, or leave copying off.

## Routines in a sandbox

With the [Routines](../routines/README.md) plugin, choose a folder on **Sandbox** under the routine's **Works in**. Each
run then gets a new container. Switch on **Bring the work back as a branch each time it stops** in the sandbox's settings,
and what a run made waits for you as a branch.

This is for routines whose work one agent does. A routine with a command, several steps, an **Only if** check or a start
from what a command prints isn't saved with a folder there. Starts from GitHub work.

## On another computer

A sandbox can run on a second computer, such as a bigger machine or one that stays on. That computer runs a small program,
the runner. It connects to Pi by itself, so no port has to be open there.

1. Open **Runners** in Pi's settings and press **Show the commands**. Only an Admin of Pi can.
2. Run them on the other computer. It needs Docker and Node 22 or newer. The code in them works once, for ten minutes.
3. In the settings of a sandbox, choose that computer under **Runs on**.

![The Runners page: this device, a connected computer, one that is away, and the commands that add another](images/runners.webp)

![Runs on, in the settings of a sandbox: this device, two other computers, and the way to add one](images/runs-on.webp)

The computer has to reach Pi at the address in the commands. A Pi that you only open on its own device, at `localhost`,
can't be reached from anywhere else. Use an address with HTTPS: without it, the network in between can read the code and the
work.

In a company network the runner may need one of these variables, set before `node`:

- `NODE_USE_ENV_PROXY=1`, so that it connects through the proxy in `HTTPS_PROXY`. Node ignores that one otherwise, and
  versions before 22.21 ignore both.
- `NODE_EXTRA_CA_CERTS=/path/to/ca.pem`, for a Pi or a proxy whose certificate comes from the company itself.

The runner has to keep running. After a restart of the computer, start it again without `--code`: it keeps its token in
`~/.local/share/pi-sandbox-runner`. Two computers with the same host name each need a `--name` of their own.

Copying the folder, **Bring back** and what other plugins put in work the same as on this device.

**If the connection breaks**, a command that is running goes on, as long as the computer is back within five minutes. After
that, or when Pi or the runner restarts, the command ends, but the sandbox and its files stay. The Sandbox tab says that the
session waits.

<img src="./images/away.webp" alt="The Sandbox tab while its computer is away: when it was last seen, and that the session waits for it" width="420">

**Whoever controls your Pi controls that computer too**, as far as its Docker reaches, which is usually everything. The
runner does only what Pi asks. Add only computers for which that is fine, and press **Remove** when you no longer need one.
Its sandboxes and their files stay on it. `docker volume ls --filter label=pi-sandboxes.pi` lists the files there.

## With several people

- Only people who may use This device can start on a copy of its folders, or bring work back, unless the sandbox's
  settings allow it to everyone. Bringing back also takes an Editor of the session. Making a sandbox that copies needs
  access to This device too.
- Everyone who may use a sandbox that copies can see the names of the folders and files of This device while they pick
  one. To hide those too, make a sandbox with **Start on a copy of a folder of This device** switched off. Each session
  then starts empty.
- A session that an agent or a plugin starts counts as started by you, the owner of Pi.
- Everyone who can read the session sees what the sandbox has.
- Roam lets only Editors start sessions. With [Places](../places/README.md), an Admin can let Participants start them in a
  sandbox too.

## What other plugins put in

A plugin can add variables and files to every sandbox, for example to sign Git in or to clone a repository into an empty
one. The Sandbox tab lists these plugins under **From other plugins**. If one fails while a sandbox starts, it doesn't
start and says why. If one fails later, the session goes on, and the tab shows it until it works again.

<img src="./images/parts.webp" alt="The Sandbox tab: GitHub is ready, Package registry fails and says why" width="420">

- **The agent can read everything they put in**, tokens too, and can send it anywhere the sandbox can reach. Such a
  plugin should only use tokens that expire soon and open little.
- Bring back covers only the copy of your folder. Push what was done in a repository that a plugin cloned, or it is
  deleted with the sandbox's files.

To write such a plugin, contribute a `ContainerPart` to `ContainerParts` from
[contract.server.ts](https://github.com/PedroKlein/pi-roam-plugins/tree/main/plugins/sandboxes/contract.server.ts), of
which your plugin declares an exact copy:

```ts
self.contribute(ContainerParts, {
	name: "GitHub",
	variables: { TOKEN_FILE: "/opt/github/token" },
	update: async ({ session, isNew, shell }, ctx) => {
		const token = await tokenFor(session, ctx);
		await shell('umask 077; mkdir -p "$1"; cat > "$1/token"', ["/opt/github"], { input: token });
	},
});
```

`update` runs in each new container before the start script and the agent, then every minute. Pass secrets as `input`:
`docker inspect` shows variables, and a script's arguments show in the list of processes. `SessionContainers` runs every
`update` of a session at once, for example when a token was withdrawn.

## What keeps the agent in

The agents of the session lose access to This device, also when they ask for it by name. If Docker isn't running or the
image can't be had, the agent's commands fail and say why. They never run on your computer instead.

A container is a good fence against mistakes, not against someone who attacks it on purpose:

- It shares the kernel with your computer, or with Docker's virtual machine on a Mac.
- It can reach the internet, your local network, and programs that listen on your computer, such as a database. What you
  copy in can be sent out.
- Only commands, files and terminals are inside. Tools that other plugins give the agent can work outside, such as those
  of [Web](../web/README.md).
- Other machines you added to Pi, such as SSH hosts, stay reachable for the agent if they were before.

## Limits

- The folder has to be in a Git repository with at least one commit.
- Submodules and files kept with Git LFS aren't copied.
- The agent can't push or open pull requests from inside: the copy has no remote and none of your keys. Bring the work
  back first. [Another plugin](#what-other-plugins-put-in) can change that.
- A server that runs in the sandbox has no port on your computer, so your browser can't open it. The
  [Browser](../browser/README.md) plugin doesn't work there either.
- Pi doesn't remove old images. `docker image ls pi-sandbox` lists them. `docker image prune -a` removes all that no
  container uses, also those that have nothing to do with Pi.
- Clusters aren't supported.
- The files of a sandbox are only on the computer it runs on. A session can't move to another one.
