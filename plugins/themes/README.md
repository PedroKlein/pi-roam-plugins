# Themes

Draws Pi in the colours of the theme your [`themes` CLI](https://github.com/PedroKlein/tools/tree/main/cmd/themes) has
active. `themes set <name>` changes every open page at once, Pi's terminals too.

| Tokyo Night | Everforest |
| --- | --- |
| ![A session in Tokyo Night](images/tokyo-night.webp) | ![The same session in Everforest](images/everforest.webp) |

| Rosé Pine Dawn | Catppuccin Latte |
| --- | --- |
| ![The same session in Rosé Pine Dawn](images/rose-pine-dawn.webp) | ![The same session in Catppuccin Latte](images/catppuccin-latte.webp) |

## When it helps

- **One theme for the whole machine.** You switch terminal, editor and bar with `themes set`, and Pi goes along.
- **Light by day, dark by night.** Whatever runs `themes set` for you takes Pi along.
- **Pi on other devices.** Your phone shows the theme of the machine Pi runs on.

## Install

[Add the plugin](../../README.md#install-a-plugin) from the folder `plugins/themes`, on the machine where `themes` runs.
The CLI is made for macOS. Run `themes set` once before you add the plugin.

## Use it

There is nothing to set. Pick a theme in a terminal, and Pi changes with it:

```sh
themes set tokyonight
```

Only the Pi's owner gets the theme, on every device they open that Pi from. Other people keep Pi's own colours.

## How it works

The plugin reads `$XDG_STATE_HOME/themes/current/theme.json` (`~/.local/state/themes/…` by default) and watches the
`themes` folder. The server turns the theme into Pi's `--semantic-color-*` CSS properties (`src/theme-file.ts`) and the
page sets them over its own. The System, Light or Dark preference stays as it is.

Pi has no plugin API for this, so an update of Pi can rename a colour, which then stays Pi's own. `npm run verify` names
each colour that went or is new.

## Limits

- Colours only: no fonts, sizes or transparency.
- Editing the active `theme.json` in place shows after the next `themes set`.
- If the plugin starts before the first `themes set`, there is no folder to watch, and it follows nothing until it is
  loaded again.
- A `theme.json` the plugin can't read leaves you Pi's own colours.
- The browser's own bar, the desktop app's window and the small working animation follow Pi's Light or Dark preference.
