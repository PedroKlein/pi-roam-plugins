// Which kind of start one is.
import type { Happening, Starting, Watched, When } from "../contract.ts";

export const isHappening = (start: Starting): start is Happening =>
	start.kind === "session" || start.kind === "routine";

export const isWatched = (start: Starting): start is Watched => start.kind === "github" || start.kind === "lines";

export const isTime = (start: Starting): start is When => !isHappening(start) && !isWatched(start);
