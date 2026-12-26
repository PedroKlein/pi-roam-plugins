# pi-roam-plugins

Plugins for [Pi Roam](https://pi.dev), by Pedro Klein. Each folder in `plugins/` is one plugin, installed into a Pi
as a folder source.

| Plugin | What it does |
| --- | --- |
| `pedroklein.places` (coming) | **Profiles** and **Workstreams**: places with no folder of their own, configured from a folder you can share (instructions, skills, MCP servers, model defaults), with a project memory and the repos a workstream works on |
| [`pedroklein.gateway`](plugins/gateway/README.md) | **Model gateway**: stable model names (`heavy-1`, `light-2`) that run on whichever of your model providers can answer, with failover, pinning and shared rests |
| [`pedroklein.ask`](plugins/ask) | Agents ask with a form (options, notes, several questions at once) and keep working until you answer; explain any question or option in private first |
| [`pedroklein.away`](plugins/away) | Mac notifications when an agent asks, finishes or fails while you aren't looking (short questions answered from the alert), and a Mac that stays awake while agents work |
| [`pedroklein.plan`](plugins/plan) | Agents keep a plan of steps you can watch, change and take part in; your steps arrive in the Inbox, and a plan in a place is shared by its sessions |
| `pedroklein.browser` | **Browser**: a headless browser for agents through [agent-browser](https://github.com/vercel-labs/agent-browser), one per agent: open, snapshot, click, fill, read, screenshot; a switch per tool |
| [`pedroklein.guard`](plugins/guard/README.md) | **Guard**: risky agent commands (force push, recursive delete, sudo, SQL deletes, secret files) wait until you allow or deny them, in the session or the Inbox; rules per place |
| `pedroklein.themes` | **Themes**: draws Pi in the colours of the [`themes` CLI](https://github.com/PedroKlein/tools/tree/main/cmd/themes)'s active theme and follows every switch |

## Install a plugin

In Pi: Plugins → Add plugin → the plugin's folder (`…/pi-roam-plugins/plugins/<name>`), or
`pi-roam plugin install <folder>`.

## Develop

Pi Roam isn't on npm yet, so the plugins compile and test against the runtime the Pi desktop app ships:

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

See [AGENTS.md](AGENTS.md) for the conventions.
