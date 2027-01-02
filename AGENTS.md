# AGENTS.md

Pi Roam plugins by Pedro Klein. Each folder in `plugins/` is one plugin (`plugin.json`, `plugin.ts`, its facets), a
folder source of a Pi. Read Pi Roam's docs before designing (agents: `pi__docs__tools`, start at `pi:writing-plugins`
and `pi:recipes`); the runtime's own plugins (`node_modules/@earendil-works/pi-roam/plugins/`) are the reference code.

## Layout

```text
plugins/<name>/    one plugin: plugin.json, plugin.ts (its name maker), contract.ts (kinds, shared by every facet),
                   server.ts / worker.ts / web.tsx (facets, each `export default defineFacet(...)`), messages.ts,
                   test/, README.md, CHANGELOG.md, tsconfig.json, biome.json
                   images/ (the README's pictures, taken by shots/), docs/<topic>.md
shots/             <plugin>.shots.ts: takes the pictures with demo data (`npm run shots`)
site/              the docs site, built from the READMEs (VitePress, its own package.json); each plugin's line is in
                   .vitepress/plugins.ts, its animation in .vitepress/theme/scenes/<plugin>.ts
scripts/           runtime.sh, link-runtime.sh, env.sh: the dev setup against the Pi desktop app's runtime
```

- Plugin names are `pedroklein.<plugin>`. Every name a plugin declares goes through its maker (`pedrokleinPlaces.thing(...)`).
- A plugin imports Pi Roam only through `@earendil-works/pi-roam/v1/*` (and `@earendil-works/elanor-react` on the page),
  never another plugin's files or `../../`. Lint enforces it.
- To call another plugin's `remote`, declare an exact copy of it: a partial one never connects, and nothing says so. Keep
  what others call in a small `remote` of its own, as Browser's `PageOpener`.
- Page code (`*.tsx`) runs in a browser: no `node:*`, nothing of `server.ts` or the store. It reaches the server
  through contracts.
- Keep exported surfaces narrow. Don't export something only so a test can reach it.

## Code

- TypeScript, strict: `tsconfig.strict.json` adds unchecked index access, unused locals and parameters, no implicit
  returns and override, on top of Pi Roam's `tsconfig.plugin.json`. (`exactOptionalPropertyTypes` is off: Pi Roam's own
  types don't compile under it.)
- Biome formats (Pi Roam's style: tabs, width 120) and runs Pi Roam's lint rules; ESLint adds typescript-eslint's
  strict and stylistic type-checked sets and the structure rules (`eslint.config.js`). Read both configs first.
- TypeScript stays on 6.x until typescript-eslint supports 7.
- Model with discriminated unions, `as const`, `satisfies` and `readonly`. No enums, namespaces or default exports
  (facets excepted: Pi Roam loads their default export).
- Simple, direct code: plain functions and data. Prefer deep modules; add an interface when two things vary across it.
- Almost no comments: only non-obvious reasons, external constraints, links. Pi Roam's own style puts a one-line doc
  comment on each exported declaration; keep that.
- Every text a person reads is a message in `messages.ts`. Prompts and tool descriptions are plain English.
- Fix the code instead of suppressing a rule. An inline suppression needs a reason.
- Data: a stored shape changes only with a new version and a migration (`pi:data`).

## Files in someone's repo

A plugin may keep what it knows about one repo in that repo, as `.roam/<plugin>.json` in its root. Repos does, with
`.roam/repos.json` (`plugins/repos/src/list-file.ts`).

- This repo's `.roam/workbench.json` lists the files that have to name each plugin. The Workbench plugin checks them.
- One file per plugin, and a plugin touches no other plugin's.
- It holds facts about that repo that are true for everyone who works on it. Nothing personal, no folder of a machine,
  no secret. What only runs on one person's Pi stays in Roam.
- A person chooses it on the page. A plugin creates the file for nobody who didn't ask, and never commits it.
- One place at a time: the file once there is one, else Roam. Agents and the page then change the file itself.
- Leave a file you can't read as it is, and say what is wrong with it.
- A file may inform. What starts something needs a person's yes, again after it changes, and no file loosens a limit: the
  agents of the repo can edit it.

## Tests

- Test observable behavior through public interfaces: a kind's server side with `kindServer`, an agent tool and prompt
  section with `testHarness`, a view on page stand-ins (`pi:testing`, `pi:recipes` "Tests").
- Mock only at system boundaries: processes (`repos`, `gh`), the filesystem, the network.
- Work in vertical slices: one failing test, the code to pass it, then the next.
- Bugs: reproduce first, write the failing test, fix, keep the test.

## Done means evidence

While you work, try the plugin with the Workbench tools if your Pi has them: they test one plugin in under a minute.

Run `npm run verify` (zero warnings) before calling work done, then load the plugin into a running Pi (Apply) and show
it working: test output, a command transcript, or what an agent in a session reports. A claim isn't evidence.

## Docs and git

- Each plugin's README says what it does and how to use it; `docs/<topic>.md` for more (Pi shows them to agents).
- A change people can see needs new pictures: update `shots/<plugin>.shots.ts` and run it. Demo data only.
- If it changes what the plugin's animation on the site shows, change its scene too.
- Write plainly: short sentences, no marketing words.
- Conventional commits (`feat(places): …`, `fix(places): …`, `chore: …`). One logical change per commit.
