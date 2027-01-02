# pi-roam-plugins

Plugins for [Pi Roam](https://pi.dev), by Pedro Klein. Each folder in `plugins/` is one plugin with a readme: what it is
for, how to use it, and pictures of it.

**New here? [Install](#install-a-plugin) [Guide](plugins/guide/README.md) first.** It shows what each of the others is for,
lets you try seven of them in a practice session, and adds the ones you want.

![An agent asks with a form and keeps working](plugins/ask/images/form.webp)

**Start here**

| Plugin | What it does |
| --- | --- |
| [Guide](plugins/guide/README.md) | Shows what the other plugins are for, takes you through seven of them in a practice session, adds the ones you miss and helps set them up. |

**Decide and steer**

| Plugin | What it does |
| --- | --- |
| [Ask](plugins/ask/README.md) | Agents ask with a form and keep working until you answer. Have any option explained in private first, or see it as a diagram, file structure or sketch. |
| [Plan](plugins/plan/README.md) | Agents keep a plan you can watch and change. Your steps arrive in the Inbox. Templates for reviews and other work that repeats. |
| [Mockups](plugins/mockups/README.md) | Agents draw screens before building them. Comment on any part, pick between options and press through them, alone or with others. They follow your design system, and the agent checks what it built against them. |
| [Presentations](plugins/presentations/README.md) | Agents make slides with you, with what to say beside each one. Comment on any part, present while others follow in their own Pi Roam, or save a PDF. |
| [Explainers](plugins/explainers/README.md) | Ask how something works and get a page to press and look into instead of a wall of text. Ask on any part for more, right there, and see what each part was recorded or read from. |
| [Artifacts](plugins/artifacts/README.md) | What Mockups, Presentations and Explainers share: comments, design systems and who is here. They need it. |
| [Findings](plugins/findings/README.md) | Reviews say who hits a problem and how much code its fix adds. You choose what to fix, and what you leave is remembered. |
| [Tree](plugins/tree/README.md) | Go back to any message and send it differently. Keep every way in one tree and switch between them. |
| [Annotate](plugins/annotate/README.md) | Mark up an agent's answer like a document and send all your notes in one message. |
| [ADHD](plugins/adhd/README.md) | Ask on the side while the agent works, write anything down and find it on one Desk, focus on one goal, also in pomodoro rounds, while the other sessions wait, and read where you were when you come back. |

**Let agents work, safely**

| Plugin | What it does |
| --- | --- |
| [Guard](plugins/guard/README.md) | Risky commands (force push, recursive delete, secret files) wait until you allow or deny them. |
| [Sandboxes](plugins/sandboxes/README.md) | Sessions that work in a container of their own, on a copy of your code. You bring their work back as a branch. |
| [Send work](plugins/send-work/README.md) | One box for all your work, over any app on your Mac or in Pi: write or say it, and it starts in the right place. Quick questions get a session that deletes itself. |
| [Pull requests](plugins/pull-requests/README.md) | Your own pull requests in one list. Failed checks go back to the session that opened them, and merged ones take their session, worktree and branch with them. |
| [Coordinator](plugins/coordinator/README.md) | One long chat that hands work to sessions of their own and gets their results back. |
| [Routines](plugins/routines/README.md) | Work that starts by itself, on a schedule or when something happens, with limits on what each run may do. |
| [Web](plugins/web/README.md) | Agents search the web with the providers you choose. Each number in an answer opens the passage behind it. |
| [Browser](plugins/browser/README.md) | A browser for agents, which you can watch and take over. |
| [Away](plugins/away/README.md) | Mac notifications when an agent asks, finishes or fails, and a Mac that stays awake meanwhile. |
| [Pets](plugins/pets/README.md) | A small pet of your own that brings you the questions agents ask, and has a life of its own meanwhile. |

**Set up Pi your way**

| Plugin | What it does |
| --- | --- |
| [Places](plugins/places/README.md) | Profiles and Workstreams: places for work that spans repos, with a memory and shared settings. Sessions start in the repo your message names. |
| [Repos](plugins/repos/README.md) | The code your repos depend on, at the version they use, for agents to read and take notes on. |
| [Terminal](plugins/terminal/README.md) | lazygit, nvim or your dev server one key away, in the folder where Pi works. Pi can go on when a command ends. |
| [Gateway](plugins/gateway/README.md) | Stable model names that run on whichever of your providers can answer. |
| [Titles](plugins/titles/README.md) | Short written session titles, always in sight above the chat. |
| [OIDC sign-in](plugins/oidc/README.md) | People sign in to a shared Pi at one or more OIDC providers, and their groups there give them their roles. |
| [Themes](plugins/themes/README.md) | Draws Pi in the colours of your terminal's theme. |
| [Workbench](plugins/workbench/README.md) | Tries the plugins you and Pi build in a test Pi of their own: pictures, the update on old data, what agents understand, and what is missing before it goes out. |

They are tested on Pi Roam 1.12.0. Each works without the others, except Mockups, Presentations and Explainers, which
need Artifacts.

## Install a plugin

A plugin runs with Pi's own rights on the machine Pi runs on, so read what you install.

### One at a time, from a clone

1. Clone this repository on the machine Pi runs on:

   ```sh
   git clone https://github.com/PedroKlein/pi-roam-plugins
   ```

2. In Pi: Plugins → Add plugin → the plugin's folder (`…/pi-roam-plugins/plugins/<name>`), or
   `pi-roam plugin install <folder>`.

Start with `plugins/guide`: [Guide](plugins/guide/README.md) then adds the others with a button each.

To update, pull the repository and press Apply on the Plugins page.

### All at once, from git

In Pi: Plugins → Add plugin → `git:github.com/PedroKlein/pi-roam-plugins`, or:

```sh
pi-roam plugin install git:github.com/PedroKlein/pi-roam-plugins
```

This turns on every plugin here. Some act by themselves: Titles makes a small model request for each session, and Away
keeps a Mac awake while agents work. Turn off what you don't want on the Plugins page, where Pi also offers updates, or
with `pi-roam plugin off pedroklein.<name>`.

Pi refuses this while one of these plugins is installed from a folder, so remove those first. Your data stays.

## Develop

The plugins compile and test against the runtime the Pi desktop app ships, the one they run on:

```sh
npm run setup          # npm install, then link the running Pi Roam into node_modules (again after a Pi update)
source scripts/env.sh  # Pi's own Node (26.15+) and the dev tools on PATH
npm run verify         # format check, lint (Biome + ESLint), typecheck, plugin checks, tests
```

Load a change into a running Pi: Apply on the Plugins page, or `pi-roam apply`.

### Browser tests

`npm test` also runs the browser tests (`openPage`: a fresh test server and a headless Chromium signed in as its
owner) when `CHROMIUM_BIN` is set; `scripts/env.sh` sets it to Playwright's headless shell when that's installed
(`npx playwright install --only-shell chromium`). Without it they're skipped. `browser.screenshot(join(SHOTS, …))`
saves a screenshot to `/tmp/pi-roam-shots/`, and a failed wait saves one there too. Agent tests run on a fake model
(`testHarness`, `testModelProvider`): no keys, no network. See `plugins/places/test/look.test.ts` and `tools.test.ts`.

`npm run test:page` runs the `*.test.tsx` files inside a page of the same Chromium (`componentPage`). It needs Pi Roam
1.12.0 or later.

### Try it in a lab Pi

A lab Pi is a second, throwaway Pi with these plugins, apart from the one you work in. Use it to click through a
change, or let an agent drive it with a headless browser (`agent-browser`) and take screenshots:

```sh
scripts/lab.sh up      # start it in /tmp/pi-lab on a free port, install plugins/* and fake models, print a sign-in link
scripts/lab.sh apply   # load your changes into it
scripts/lab.sh link    # a new sign-in link
scripts/lab.sh down    # stop it and delete its folder
```

`PI_LAB=<name>` gives each agent its own lab Pi (`/tmp/pi-<name>`); `PI_LAB_PORT` picks the port. Its sessions run on
**Fake models** (Pi Roam's test model provider, renamed): add it from the model picker ("Add a model provider", then
`lab.faux-model.faux`), pick `faux-1`, and every message gets the answer "ok". No keys, no network.

With [Workbench](plugins/workbench/README.md) in your Pi, agents try a plugin this way by themselves, with one made-up
session instead of a whole Pi, and test its update too.

### Pictures and the docs site

`npm run shots` takes every picture in the readmes again (`PLUGIN=ask npm run shots` for one plugin). Like the browser
tests, it opens a fresh Pi with demo data and a fake model in a headless Chromium (`shots/<plugin>.shots.ts`), and
writes to `plugins/<plugin>/images/`. The browser pictures also need `agent-browser`.

The site is made from these readmes, so there is one text to change:

```sh
cd site
npm ci
npm run dev    # look at it while you write
npm run build  # what gets published; fails on a dead link
```

Each plugin also has a line in `site/.vitepress/plugins.ts` and a small animation of it at work in
`site/.vitepress/theme/scenes/<plugin>.ts`, drawn in HTML with the texts of the real screen. `player.ts` plays it, and the
build fails for a plugin that has none. Change the scene when the screen it shows changes. The hours on the homepage are in
`theme/day.ts`.

See [AGENTS.md](https://github.com/PedroKlein/pi-roam-plugins/blob/main/AGENTS.md) for the conventions.
