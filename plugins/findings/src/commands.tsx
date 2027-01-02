// The ready-made requests behind `/`. Roam lets a plugin put words in the message box, not send them, so a pick writes
// the request there for the person to read, change and send.
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import type { TextSourceProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import { useWords } from "./words.ts";

const COMMANDS = [
	{ name: "review", hint: "commandReview", text: "commandReviewText" },
	{ name: "review-pr", hint: "commandPr", text: "commandPrText" },
	{ name: "pr-comments", hint: "commandComments", text: "commandCommentsText" },
	{ name: "review-big", hint: "commandBig", text: "commandBigText" },
	{ name: "second-look", hint: "commandSecond", text: "commandSecondText" },
	{ name: "simplify", hint: "commandSimplify", text: "commandSimplifyText" },
] as const;

export function CommandSource({ query, where: { session }, report }: TextSourceProps): ReactNode {
	const t = useWords();

	useEffect(() => {
		const items = COMMANDS.map(({ name, hint, text }) => ({
			key: name,
			label: name,
			hint: t(hint),
			score: rankLabel(query, name),
			insert: t(text),
		}));

		report({ query, items: session === undefined ? [] : items.filter(({ score }) => score > 0), done: true });
	}, [query, report, session, t]);

	return null;
}
