import type { PersonId } from "@earendil-works/pi-roam/v1";
import { useMe } from "@earendil-works/pi-roam/v1/web";
import type { Step, Who } from "../contract.ts";
import { useWords, type Words } from "./words.ts";

export interface Me {
	readonly person: PersonId | undefined;
	/** "You" for oneself, else the name. */
	readonly name: (who: Who) => string;
	/** Whether `step` waits for someone else. */
	readonly leaves: (step: Step) => boolean;
}

export function useMeHere(): Me {
	const me = useMe();
	const t: Words = useWords();
	const person = me?.kind === "person" ? me.person : undefined;

	return {
		person,
		name: (who) => (who.person === person ? t("you") : who.name),
		leaves: ({ who }) => who !== undefined && who.person !== person,
	};
}
