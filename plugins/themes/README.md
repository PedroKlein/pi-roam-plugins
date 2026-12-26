# Themes

Draws Pi in the colours of the theme your [`themes` CLI](https://github.com/PedroKlein/tools/tree/main/cmd/themes) has
active. `themes set <name>` changes every open page at once, terminals too.

| Tokyo Night | Everforest |
| --- | --- |
| ![A session in Tokyo Night](images/tokyo-night.webp) | ![The same session in Everforest](images/everforest.webp) |

| Rosé Pine Dawn | Catppuccin Latte |
| --- | --- |
| ![The same session in Rosé Pine Dawn](images/rose-pine-dawn.webp) | ![The same session in Catppuccin Latte](images/catppuccin-latte.webp) |

## When it helps

- **One theme for the whole machine.** You switch terminal, editor and bar with `themes set`, and Pi was the one window
  that stayed as it was.
- **Light by day, dark by night.** Whatever runs `themes set` for you takes Pi along.
- **Pi on other devices.** Your phone shows the theme of the machine Pi runs on.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/themes`. It needs the [`themes` CLI](https://github.com/PedroKlein/tools/tree/main/cmd/themes).

## Use it

The plugin runs on the machine where `themes` runs. There is nothing to set: it reads
`$XDG_STATE_HOME/themes/current/theme.json` (`~/.local/state/themes/…` by default) and watches that folder.

```sh
themes set tokyonight
```

Only the Pi's owner gets the theme, on every device they open that Pi from. Other people keep Pi's own colours.

## How it works

The server turns the theme into Pi's `--semantic-color-*` CSS properties (`src/theme-file.ts`) and the page sets them on
its root, over the light or dark ones. The System, Light or Dark preference stays as it is.

Pi has no plugin API for this, so an update can rename a colour. `test/theme-file.test.ts` compares the plugin with the
installed Pi's stylesheet and names each colour that went or is new: run `npm run verify` after a Pi update.

## Limits

- Colours only: no fonts, sizes or transparency.
- Editing the active `theme.json` in place shows after the next `themes set`.
- Run `themes set` once before the plugin starts. Without the state folder it follows nothing until it is loaded again.
- The browser's own bar, the desktop app's window and the small working animation follow Pi's Light or Dark preference.
