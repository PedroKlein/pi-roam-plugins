import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import { type Connection, repoWords, VERBS } from "./connections.ts";

/** A connection in words: the repo it starts from, how it relates, the repo it ends at. */
export function useConnectionWords(): (connection: Connection) => readonly [string, string, string] {
	const { t } = useMessages(messages);

	return ({ from, kind, to }) => [repoWords(from).name, t("inSentence", t(VERBS[kind][0])), repoWords(to).name];
}
