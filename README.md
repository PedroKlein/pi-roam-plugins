# pi-roam-plugins

Plugins for [Pi Roam](https://pi.dev), by Pedro Klein. Each folder in `plugins/` is one plugin, installed into a Pi
as a folder source.

| Plugin | What it does |
| --- | --- |
| `pedroklein.places` (coming) | **Profiles** and **Workstreams**: places with no folder of their own, configured from a folder you can share (instructions, skills, MCP servers, model defaults), with a project memory and the repos a workstream works on |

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

See [AGENTS.md](AGENTS.md) for the conventions.
