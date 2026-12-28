// Things a pet can wear or hold in a trick, drawn well once, since models are bad at pixels.

export type Where = "head" | "left" | "right" | "front" | "under" | "around";

interface Thing {
	readonly where: Where;
	/** The first can be another colour. */
	readonly colours: Readonly<Record<string, string>>;
	readonly frames: readonly (readonly string[])[];
}

const DRUM = ["..wwwwwwwww..", "..aaaaaaaaa..", "..ayayayaya..", "..aaaaaaaaa..", "..wwwwwwwww.."];

const ROD = [
	"....bbb.",
	"...b...a",
	"..b....a",
	"..b....a",
	".b.....a",
	".b.....a",
	".b.....a",
	"b.......",
	"b.......",
	"b.......",
];

export const THINGS: Readonly<Record<string, Thing>> = {
	"top hat": {
		where: "head",
		colours: { a: "#7d7fa8", r: "#e2574c" },
		frames: [["..aaaaaa..", "..aaaaaa..", "..aaaaaa..", "..aaaaaa..", "..rrrrrr..", "..aaaaaa..", "aaaaaaaaaa"]],
	},
	"party hat": {
		where: "head",
		colours: { a: "#a56de2", y: "#ffd84d" },
		frames: [["...yy...", "...yy...", "...aa...", "..aaya..", "..ayaa..", ".aaaaya.", ".yaaaaa.", "aaaayaaa"]],
	},
	crown: {
		where: "head",
		colours: { a: "#ffd23e", r: "#e2574c" },
		frames: [["a...aa...a", "aa.aaaa.aa", "aaaaaaaaaa", "aaraaaaraa", "aaaaaaaaaa"]],
	},
	drum: {
		where: "front",
		colours: { a: "#e2574c", w: "#ffffff", y: "#ffd23e", s: "#7a4326" },
		frames: [
			["s............", ".s...........", "..s.......sss", ...DRUM],
			["............s", "...........s.", "sss.......s..", ...DRUM],
		],
	},
	guitar: {
		where: "front",
		colours: { a: "#e2574c", h: "#5b2f22", n: "#e8c08a" },
		frames: [
			[
				"...........nn",
				"..........nn.",
				".aaa....nnn..",
				"aaaaa.nnn....",
				"aahhannn.....",
				"aahhaaa......",
				"aaaaaaa......",
				".aaaaa.......",
			],
		],
	},
	"fishing rod": {
		where: "right",
		colours: { b: "#c98a4b", a: "#d9ecf5", f: "#4cc3f0", e: "#ffffff" },
		frames: [
			[...ROD, "b.......", "b......."],
			[...ROD.slice(0, 6), ".b...ff.", "b...ffef", "b...ffff", "b....ff.", "b...f..f", "b......."],
		],
	},
	skateboard: {
		where: "under",
		colours: { a: "#ff4f8b", w: "#ffe9b0" },
		frames: [["a..............a", ".aaaaaaaaaaaaaa.", "...ww......ww..."]],
	},
	umbrella: {
		where: "right",
		colours: { a: "#e2574c", w: "#ffffff", b: "#c98a4b" },
		frames: [
			[
				"...aa...",
				".aawwaa.",
				"aaawwaaa",
				"aaawwaaa",
				"a..b...a",
				"...b....",
				"...b....",
				"...b....",
				"...b....",
				".b.b....",
				".bbb....",
			],
		],
	},
	balloon: {
		where: "right",
		colours: { a: "#ff6b8a", w: "#ffffff", s: "#d9ecf5" },
		frames: [
			[
				"..aaa..",
				".awaaa.",
				"aawaaaa",
				"aaaaaaa",
				".aaaaa.",
				"..aaa..",
				"...s...",
				"...s...",
				"..s....",
				"..s....",
				".s.....",
				".s.....",
			],
		],
	},
	sword: {
		where: "right",
		colours: { a: "#d5e3f0", y: "#ffd23e", b: "#a8663a" },
		frames: [[...Array.from({ length: 9 }, () => "..aa.."), "yyyyyy", "..bb..", "..bb.."]],
	},
	flower: {
		where: "right",
		colours: { a: "#ff7fb0", y: "#ffd23e", g: "#63c063" },
		frames: [[".aa.aa.", "aaayaaa", ".ayyya.", "aaayaaa", ".aa.aa.", "...g...", ".g.g...", ".ggg...", "...g..."]],
	},
	ball: {
		where: "around",
		colours: { a: "#5fd0e8", w: "#ffffff" },
		frames: [[".aa.", "awaa", "aaaa", ".aa."]],
	},
	fruit: {
		where: "around",
		colours: { a: "#ff9a1f", w: "#ffe0a8", g: "#63c063" },
		frames: [["..gg.", ".aaa.", "awaaa", "aaaaa", ".aaa."]],
	},
	star: {
		where: "around",
		colours: { a: "#ffd84d" },
		frames: [["..a..", "aaaaa", ".aaa.", "aa.aa"]],
	},
	heart: {
		where: "around",
		colours: { a: "#ff5c7a", w: "#ffd0da" },
		frames: [["aa.aa", "awaaa", "aaaaa", ".aaa.", "..a.."]],
	},
};
