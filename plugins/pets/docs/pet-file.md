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
| `says` | What it says now and then, per mood: `calm`, `work`, `ask`, `done`, `failed`. Up to 12 lines of 80 characters each. Optional. |
| `size` | Width and height of its grid, up to 64 each. About 20 by 20 suits the others. |
| `colours` | Up to 32, each with a `key` of one character and a `hex`. |
| `outline` | The key of the colour drawn around the whole pet. Optional. |
| `gait` | How it gets around: `walk`, `hop`, `float`, `slide` or `roll`. |
| `plain` | `true` leaves out the letter, the laptop, the paper, the Zs and the tear. Optional. |
| `parts` | Up to 60, drawn in order, so the last one is in front. |

## A part

`name` and `at` (its left and top pixel; the pet faces right), and exactly one of:

- `rows`: its pixels, a text per line and a colour key per pixel. `.` is empty.
- `frames`: several `rows`, shown in turn.
- `oval` or `box`: width and height of a shape filled with `colour`.

And, when you want them:

- `mirror`: `true` draws it a second time on the other side.
- `moves`: `breathe` (the default), `still`, `step`, `wag`, `flap`, `sway`, `wave`, `bounce`, `blink` or `twinkle`.
- `hidden`: `true` leaves it out.
- `when`: another look in a mood, with the same fields: `{ "sleep": { "at": [6, 4] } }`. The moods are `calm`, `walk`,
  `hop`, `work`, `ask`, `done`, `failed`, `read` and `sleep`.

Pets says what is wrong when a file can't be used, such as a colour key that has no colour.

## A pet with every frame painted

Instead of `size`, `colours`, `gait` and `parts`, a pet can carry a picture. It is what a Codex pet becomes when you open
it.

| Field | What it is |
| --- | --- |
| `sheet` | A PNG or WebP as a `data:` address, up to 1.5 million characters: 8 columns and 9 rows of cells of one size. |
| `frames` | How many frames each row has, nine numbers. |
| `smooth` | `true` for a painted picture, `false` for pixel art. |

The rows are, from the top: idle, running right, running left, waving, jumping, failed, waiting, working and reading.
