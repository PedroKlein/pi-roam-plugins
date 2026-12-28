// The pets that come with the plugin: animals and things, each also an example of what a description can do.
import type { Drawn } from "./pet.ts";

const INK = { key: "k", hex: "#2b2233" } as const;
const WHITE = { key: "w", hex: "#ffffff" } as const;
const EYE = ["wk", "kk", "kk"];

const SAD = { rows: [".k", "k."] };

const PIP: Drawn = {
	pet: 1,
	name: "Pip",
	about: "An orange cat who loves mail.",
	nature: { lively: 6, curious: 9, friendly: 7, sleepy: 5 },
	says: {
		calm: [
			"I sat on the diff. It is warm.",
			"Knocked a semicolon off the table.",
			"Is it lunch? It feels like lunch.",
		],
		work: ["They type. I supervise.", "Shh. Someone is thinking."],
		ask: ["Mail! It's for you."],
		done: ["All done. Pets, please."],
		failed: ["It fell. I didn't push it."],
		poked: ["Do that again and I sit on Enter.", "Mrrp?"],
		petted: ["Left ear. Left ear!", "Fine. Five more minutes."],
	},
	size: [21, 19],
	colours: [
		INK,
		WHITE,
		{ key: "o", hex: "#f4a259" },
		{ key: "d", hex: "#d9803a" },
		{ key: "c", hex: "#ffe3bd" },
		{ key: "p", hex: "#f2788f" },
	],
	outline: "k",
	gait: "walk",
	parts: [
		{ name: "tail", at: [0, 9], rows: [".dd", "dd.", "d..", "dd.", ".ddd"], moves: "wag" },
		{ name: "ear", at: [4, 0], mirror: true, moves: "breathe", rows: ["o....", "oo...", "opo..", "oppoo", "ooooo"] },
		{ name: "foot", at: [5, 16], mirror: true, moves: "step", rows: ["dddd", "dddd"] },
		{ name: "body", at: [3, 4], oval: [15, 13], colour: "d" },
		{ name: "fur", at: [3, 3], oval: [14, 13], colour: "o" },
		{ name: "belly", at: [6, 11], oval: [9, 6], colour: "c" },
		{ name: "arm", at: [2, 11], mirror: true, moves: "wave", rows: ["dd", "dd"] },
		{ name: "eye", at: [6, 7], mirror: true, moves: "blink", rows: EYE, when: { failed: SAD } },
		{ name: "cheek", at: [5, 11], mirror: true, rows: ["p"] },
		{ name: "mouth", at: [10, 11], rows: ["k"], when: { ask: { rows: ["k", "k"] } } },
	],
};

const MOSS: Drawn = {
	pet: 1,
	name: "Moss",
	about: "A mossy axolotl who naps a lot.",
	nature: { lively: 3, curious: 5, friendly: 6, sleepy: 10 },
	says: {
		calm: ["Regrew a leg. Slow day.", "Floating counts as working."],
		work: ["Bubbling along."],
		ask: ["Someone needs a yes or a no."],
		done: ["Done. Nap?"],
		failed: ["It broke. It can grow back."],
		poked: ["Squish.", "I was nearly asleep."],
		petted: ["Bloop.", "Mind the gills."],
	},
	size: [23, 17],
	colours: [
		INK,
		WHITE,
		{ key: "g", hex: "#7fc29b" },
		{ key: "d", hex: "#559b76" },
		{ key: "c", hex: "#d9f2df" },
		{ key: "p", hex: "#e07a9a" },
	],
	outline: "k",
	gait: "walk",
	parts: [
		{
			name: "gills",
			at: [0, 1],
			mirror: true,
			moves: "flap",
			rows: ["pp...", "..pp.", ".....", "ppppp", ".....", "..ppp", "pp..."],
		},
		{ name: "foot", at: [6, 14], mirror: true, moves: "step", rows: ["ddd", "ddd"] },
		{ name: "body", at: [4, 2], oval: [15, 13], colour: "d" },
		{ name: "skin", at: [4, 1], oval: [14, 13], colour: "g" },
		{ name: "belly", at: [7, 9], oval: [9, 5], colour: "c" },
		{ name: "eye", at: [6, 5], mirror: true, moves: "blink", rows: EYE, when: { failed: SAD } },
		{ name: "cheek", at: [6, 9], mirror: true, rows: ["p"] },
		{ name: "smile", at: [10, 8], rows: ["k.k", ".k."], when: { ask: { rows: [".k.", ".k."] } } },
	],
};

const BOLT: Drawn = {
	pet: 1,
	name: "Bolt",
	about: "A small blue robot with an antenna.",
	nature: { lively: 7, curious: 7, friendly: 6, sleepy: 2 },
	says: {
		calm: ["Dusting the cache.", "Beep. That was a joke."],
		work: ["Watching the watchers."],
		ask: ["Input required. Yours."],
		done: ["Task complete. Lamp on."],
		failed: ["Error. I turned my lamp red."],
		poked: ["Button found. It is me.", "Input received."],
		petted: ["Affection.exe is running.", "My fan just sped up."],
	},
	size: [17, 20],
	colours: [
		INK,
		{ key: "b", hex: "#8fa6e8" },
		{ key: "d", hex: "#657dc9" },
		{ key: "s", hex: "#1f2a4d" },
		{ key: "l", hex: "#7df0d0" },
		{ key: "y", hex: "#ffd166" },
		{ key: "r", hex: "#ff7b7b" },
	],
	outline: "k",
	gait: "slide",
	parts: [
		{ name: "antenna", at: [8, 2], box: [1, 4], colour: "d" },
		{ name: "lamp", at: [7, 0], rows: ["yyy", "yyy"], moves: "twinkle", when: { failed: { rows: ["rrr", "rrr"] } } },
		{
			name: "wheels",
			at: [3, 17],
			frames: [
				["ddddddddddd", ".kd.kd.kd.k"],
				["ddddddddddd", ".dk.dk.dk.d"],
			],
			moves: "still",
		},
		{ name: "arm", at: [0, 11], mirror: true, moves: "wave", rows: ["dd", "dd", "bb"] },
		{ name: "body", at: [2, 6], box: [13, 11], colour: "b" },
		{ name: "shade", at: [2, 15], box: [13, 2], colour: "d" },
		{ name: "screen", at: [4, 8], box: [9, 6], colour: "s" },
		{
			name: "eye",
			at: [5, 9],
			mirror: true,
			moves: "blink",
			rows: ["ll", "ll", "ll"],
			when: { failed: { rows: ["r.", ".r", "r."] }, done: { rows: [".l", "l."] } },
		},
	],
};

const BOO: Drawn = {
	pet: 1,
	name: "Boo",
	about: "A shy ghost who only haunts failing tests.",
	nature: { lively: 4, curious: 8, friendly: 4, sleepy: 6 },
	says: {
		calm: ["Haunting an old branch.", "Boo. Sorry."],
		work: ["I look over their shoulders. Politely."],
		ask: ["Boo! A question."],
		done: ["It passed on. In a good way."],
		failed: ["It wasn't me this time."],
		poked: ["You can touch me?!", "Eep."],
		petted: ["Nobody has done that since 1883.", "Cold hands? Same."],
	},
	size: [17, 18],
	colours: [
		{ key: "k", hex: "#4a4468" },
		{ key: "w", hex: "#f7f5ff" },
		{ key: "s", hex: "#d5cff0" },
		{ key: "p", hex: "#f7a8c4" },
	],
	outline: "k",
	gait: "float",
	parts: [
		{ name: "arm", at: [0, 8], mirror: true, moves: "wave", rows: [".ww", "www"] },
		{ name: "head", at: [2, 0], oval: [13, 14], colour: "w" },
		{ name: "sheet", at: [2, 7], box: [13, 8], colour: "w" },
		{ name: "fold", at: [12, 5], box: [3, 10], colour: "s" },
		{
			name: "hem",
			at: [2, 15],
			frames: [
				["www.www.sss", ".w...w...s."],
				["ww.www.wsss", "w...w...ss."],
			],
			moves: "still",
		},
		{ name: "eye", at: [5, 5], mirror: true, moves: "blink", rows: ["kk", "kk", "kk"] },
		{ name: "blush", at: [4, 9], mirror: true, rows: ["pp"] },
		{
			name: "mouth",
			at: [8, 9],
			rows: ["k"],
			when: { ask: { rows: ["k", "k"] }, failed: { rows: ["k", "k", "k"] } },
		},
	],
};

const BREW: Drawn = {
	pet: 1,
	name: "Brew",
	about: "A teapot that boils when somebody has to decide.",
	nature: { lively: 5, curious: 4, friendly: 9, sleepy: 4 },
	says: {
		calm: ["Short and stout. Thanks for asking.", "Steeping."],
		work: ["Keep it hot, they are at it."],
		ask: ["I'm boiling over. Please decide."],
		done: ["Poured. Enjoy."],
		failed: ["Spilled a bit."],
		poked: ["Careful, hot.", "Clink."],
		petted: ["That's my good side.", "Warming up."],
	},
	size: [24, 18],
	colours: [
		INK,
		WHITE,
		{ key: "t", hex: "#4f9db0" },
		{ key: "d", hex: "#35788a" },
		{ key: "l", hex: "#a5dbe6" },
		{ key: "g", hex: "#f2c14e" },
		{ key: "s", hex: "#c8d3da" },
	],
	outline: "k",
	gait: "hop",
	parts: [
		{ name: "handle", at: [0, 6], rows: ["..ddd", ".d...", "d....", "d....", ".d...", "..ddd"], moves: "breathe" },
		{
			name: "spout",
			at: [17, 5],
			rows: [".....tt", "....ttt", "...ttt.", ".tttt..", "ttttt..", "tttt..."],
			moves: "breathe",
		},
		{ name: "foot", at: [7, 16], box: [10, 2], colour: "d", moves: "still" },
		{ name: "pot", at: [4, 4], oval: [16, 13], colour: "d" },
		{ name: "glaze", at: [4, 3], oval: [15, 13], colour: "t" },
		{ name: "shine", at: [6, 6], rows: [".ll", "l..", "l.."] },
		{ name: "lid", at: [7, 2], rows: [".dddddddd.", "dddddddddd"], moves: "bounce" },
		{ name: "knob", at: [11, 0], box: [2, 2], colour: "g", moves: "bounce" },
		{
			name: "steam",
			at: [22, 0],
			frames: [
				["s.", ".s", "s."],
				[".s", "s.", ".s"],
			],
			moves: "still",
			hidden: true,
			when: { ask: { hidden: false }, work: { hidden: false } },
		},
		{ name: "eye", at: [8, 8], mirror: true, moves: "blink", rows: ["kk", "kk"], when: { failed: SAD } },
		{ name: "mouth", at: [11, 11], rows: ["kk"] },
	],
};

const PRICKLE: Drawn = {
	pet: 1,
	name: "Prickle",
	about: "A cactus who is softer than it looks.",
	nature: { lively: 2, curious: 4, friendly: 5, sleepy: 6 },
	says: {
		calm: ["No hugs before standup.", "Watered in spring. I'm good."],
		work: ["Standing still, professionally."],
		ask: ["A thorny one for you."],
		done: ["It bloomed!"],
		failed: ["Ouch. That was sharp."],
		poked: ["Bold of you.", "You first. Ow?"],
		petted: ["Nobody ever does that.", "Mind the... never mind. Go on."],
	},
	size: [19, 21],
	colours: [
		INK,
		WHITE,
		{ key: "g", hex: "#6fb36b" },
		{ key: "d", hex: "#4c8c4f" },
		{ key: "n", hex: "#e6f4c8" },
		{ key: "f", hex: "#ff8fb1" },
		{ key: "y", hex: "#ffd166" },
		{ key: "b", hex: "#c8794f" },
		{ key: "r", hex: "#a65c38" },
	],
	outline: "k",
	gait: "hop",
	parts: [
		{ name: "arm", at: [1, 7], moves: "wave", rows: ["gg...", "gg...", "ggggg", ".gggg"] },
		{ name: "short arm", at: [13, 5], moves: "wave", rows: ["...gg", "...gg", "ggggg", "gggg."] },
		{ name: "body", at: [5, 2], oval: [9, 18], colour: "g", moves: "still" },
		{ name: "shade", at: [12, 6], box: [1, 9], colour: "d", moves: "still" },
		{
			name: "needles",
			at: [6, 5],
			rows: ["..n....", "......", ".....n.", "......", "......", "......", "n.....", "...n..."],
			moves: "still",
		},
		{ name: "flower", at: [7, 0], rows: [".f.f.", "ffyff", ".fff."], moves: "sway" },
		{
			name: "pot",
			at: [4, 14],
			rows: ["bbbbbbbbbbb", "bbbbbbbbbbb", ".rbbbbbbbr.", ".rbbbbbbbr.", "..rbbbbbr..", "..rrrrrrr.."],
			moves: "still",
		},
		{ name: "eye", at: [7, 8], mirror: true, moves: "blink", rows: ["k", "k"], when: { failed: { rows: ["k"] } } },
		{ name: "smile", at: [8, 11], rows: ["k.k", ".k."], when: { failed: { rows: [".k.", "k.k"] } } },
	],
};

/** The one a person has before they made any. */
export const FIRST = PIP;

export const STARTERS: readonly Drawn[] = [PIP, MOSS, BOLT, BOO, BREW, PRICKLE];
