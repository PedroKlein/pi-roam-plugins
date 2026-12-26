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
site/              the docs site, built from the READMEs (VitePress, its own package.json)
scripts/           runtime.sh, link-runtime.sh, env.sh: the dev setup against the Pi desktop app's runtime
```

- Plugin names are `pedroklein.<plugin>`. Every name a plugin declares goes through its maker (`pedrokleinPlaces.thing(...)`).
- A plugin imports Pi Roam only through `@earendil-works/pi-roam/v1/*` (and `@earendil-works/elanor-react` on the page),
  never another plugin's files or `../../`. Lint enforces it.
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

## Tests

- Test observable behavior through public interfaces: a kind's server side with `kindServer`, an agent tool and prompt
  section with `testHarness`, a view on page stand-ins (`pi:testing`, `pi:recipes` "Tests").
- Mock only at system boundaries: processes (`repos`, `gh`), the filesystem, the network.
- Work in vertical slices: one failing test, the code to pass it, then the next.
- Bugs: reproduce first, write the failing test, fix, keep the test.

## Done means evidence

Run `npm run verify` (zero warnings) before calling work done, then load the plugin into a running Pi (Apply) and show
it working: test output, a command transcript, or what an agent in a session reports. A claim isn't evidence.

## Docs and git

- Each plugin's README says what it does and how to use it; `docs/<topic>.md` for more (Pi shows them to agents).
- A change people can see needs new pictures: update `shots/<plugin>.shots.ts` and run it. Demo data only.
- Write plainly: short sentences, no marketing words.
- Conventional commits (`feat(places): …`, `fix(places): …`, `chore: …`). One logical change per commit.
