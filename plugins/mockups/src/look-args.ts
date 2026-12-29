// What an agent may ask to read of a look.
import { arr, bool, described, opt, str } from "@earendil-works/pi-roam/v1";

export const ASKED = {
	parts: opt(
		described(arr(str({ min: 1, max: 80 }), { max: 20 }), "The HTML of these parts, in each of their states."),
	),
	screen: opt(described(str({ min: 1, max: 120 }), "The whole HTML of this good screen, to begin from.")),
	css: opt(described(bool(), "All its classes.")),
};
