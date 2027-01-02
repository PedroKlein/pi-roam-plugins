# Pet files

A pet is one JSON object, saved as `<name>.pet.json`. It describes a creature or thing part by part, and Pets draws and
animates it. This is a whole one:

```json
{
	"pet": 1,
	"name": "Dot",
	"about": "A slime who means well.",
	"says": { "calm": ["Blob."], "ask": ["Blob! For you."] },
	"size": [16, 12],
	"colours": [
		{ "key": "k", "hex": "#20302a" },
		{ "key": "g", "hex": "#5fbf7a" },
		{ "key": "l", "hex": "#a6e8b4" }
	],
	"outline": "k",
	"gait": "hop",
	"parts": [
		{ "name": "body", "at": [1, 2], "oval": [14, 10], "colour": "g" },
		{ "name": "shine", "at": [4, 4], "rows": ["ll", "l."] },
		{ "name": "eye", "at": [5, 6], "rows": ["k", "k"], "mirror": true, "moves": "blink" }
	]
}
```

## The pet

| Field | What it is |
| --- | --- |
| `pet` | `1`, the version of this format. |
| `name`, `about` | Up to 40 and 200 characters. |
| `nature` | What it is like: `lively`, `curious`, `friendly` and `sleepy`, each from 0 to 10, 5 without. Optional. |
| `character` | How it talks and behaves, up to 500 characters, for the model that plays it. Optional. |
| `says` | What it says: `calm`, `work`, `ask`, `done`, `failed`, and when it is `poked` or `petted`. Up to 12 lines for each, of up to 80 characters. Optional. |
| `size` | Width and height of its grid, up to 64 each. About 20 by 20 suits the others. |
| `colours` | Up to 32, each with a `key` of one character and a `hex`. |
| `outline` | The key of the colour drawn around the whole pet. Optional. |
| `gait` | How it gets around: `walk`, `hop`, `float`, `slide` or `roll`. |
| `plain` | `true` leaves out the letter, the laptop, the paper, the Zs and the tear. Optional. |
| `parts` | Up to 60, drawn in order, so the last one is in front. |
| `tricks` | Up to 24 movements it learned, see below. Optional. |

## A part

`name` and `at` (its left and top pixel; the pet faces right), and exactly one of:

- `rows`: its pixels, a text per line and a colour key per pixel. `.` is empty.
- `frames`: up to 12 `rows`, shown in turn.
- `oval` or `box`: width and height of a shape filled with `colour`.

And, when you want them:

- `mirror`: `true` draws it a second time on the other side.
- `moves`: `breathe` (the default), `still`, `step`, `wag`, `flap`, `sway`, `wave`, `bounce`, `blink`, `twinkle` or `orbit` (it
  goes around its place in a ring; several follow each other).
- `hidden`: `true` leaves it out.
- `when`: another look in a mood, with the same fields: `{ "sleep": { "at": [6, 4] } }`. The moods are `calm`, `walk`,
  `hop`, `work`, `ask`, `done`, `failed`, `read` and `sleep`.

## A trick

```json
{
	"name": "bounce a ball",
	"says": "Boing.",
	"colours": [{ "key": "r", "hex": "#e2574c" }],
	"parts": [{ "name": "ball", "at": [14, 0], "frames": [["rr", "rr"], ["..", "..", "..", "rr", "rr"]] }],
	"steps": [{ "ms": 150, "stretch": [112, 84] }, { "ms": 250, "by": [0, -4], "mood": "hop" }, { "ms": 200 }],
	"times": 3
}
```

| Field | What it is |
| --- | --- |
| `name` | Up to 30 characters: what you tell it to do. |
| `says` | A line it says meanwhile. Optional. |
| `steps` | Up to 24, one after the other. |
| `times` | How often it does all of them, up to 8. Optional. |
| `parts`, `colours` | What it wears or holds meanwhile, like the parts of a pet, up to 20. New colours need new keys. Optional. |

A step takes `ms` milliseconds, 40 to 4000, and says how the pet is at its end:

- `mood`: how it looks and moves meanwhile, `calm` without.
- `by`: how far it is from where it stands, right and down, in its own pixels, from -40 to 40.
- `turn`: how far it is turned, in degrees, from -1080 to 1080.
- `stretch`: its width and height, in percent, from 20 to 200.
- `left`: `true` looks left.

A painted pet can have tricks too, without `parts`.

Pets says what is wrong when a file can't be used, such as a colour key that has no colour.

## A pet with every frame painted

Instead of `size`, `colours`, `gait` and `parts`, a pet can carry a picture. It is what a Codex pet becomes when you open
it.

| Field | What it is |
| --- | --- |
| `sheet` | A PNG or WebP as a `data:` address, up to 1.5 million characters: 8 columns and 9 rows of cells of one size. |
| `frames` | How many frames each row has: nine numbers, each from 0 to 8. |
| `smooth` | `true` for a painted picture, `false` for pixel art. |

The rows are, from the top: idle, running right, running left, waving, jumping, failed, waiting, working and reading. To
walk left, Pets mirrors the row for right, and a painted pet sleeps with the idle row.
