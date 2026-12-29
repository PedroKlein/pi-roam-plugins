import type { RequestView } from "@earendil-works/pi-roam/v1";
import { useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { AskAnswer } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Voter } from "./votes.ts";

/** Who voted for what so far; nobody until I voted, as the server tells no one earlier. */
export function useVoters(answers: RequestView["answers"]): readonly Voter[] {
	const { t } = useMessages(messages);
	const me = useMe();

	return (answers ?? []).flatMap(({ person, name = "", answer }) =>
		// The server checked each against the request type's answer.
		answer === null
			? []
			: [
					{
						name: me?.kind === "person" && me.person === person ? t("votedYou") : name,
						answer: answer as AskAnswer,
					},
				],
	);
}
