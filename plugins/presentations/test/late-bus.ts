// A whole talk, from the slides that come with the plugin.
import { GOOD_SLIDES } from "../src/good-slides.ts";

const said = (slide: keyof typeof GOOD_SLIDES, title: string, notes: string) => ({
	slide,
	title,
	notes,
	html: GOOD_SLIDES[slide],
});

export const LATE_BUS = [
	said("cover", "The last bus leaves too early", "Thank the three gates for the survey. Keep this one short."),
	said(
		"claim",
		"38 of 100 walk home",
		"Let them count the dots. Everyone here has a colleague among them. The walk to the station takes forty minutes.",
	),
	said(
		"chart",
		"People board until one",
		"Route 4 is the only one that runs after midnight. Someone will ask about weekends: they are higher, not lower.",
	),
	said("steps", "One more bus an hour", "No new drivers. Say that twice."),
	said("sides", "What you can choose", "The right column is our estimate for the first row. Say so before they ask."),
	said("ask", "Say yes to six months", "Say the date, then stop talking."),
];
