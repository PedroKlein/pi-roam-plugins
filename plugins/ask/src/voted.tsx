// A vote that goes on: its line over the form, and what everyone picked so far, shown once one has voted.
import { Button, Stack } from "@earendil-works/elanor-react";
import { PersonIcon, type RequestFormProps, useMe, useMessages, useRequest } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { AskAnswer, AskInput } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";
import { votedRows, voteOf } from "./votes.ts";

type Props = RequestFormProps<AskInput, AskAnswer>;

interface VoteLineProps extends Pick<Props, "progress"> {
	readonly decide: "majority" | "everyone";
}

export function VoteLine({ decide, progress: { answered, declined, of } }: VoteLineProps): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["voteLine"]} data-ask-vote={decide}>
			<PersonIcon />
			<span>{t(decide === "majority" ? "majorityVotes" : "everyoneVotes")}</span>
			<span>{t("votesIn", answered + declined, of)}</span>
		</div>
	);
}

export function Voted(props: Props & { readonly onChange: () => void }): ReactNode {
	const { request, input, progress, mine, canAnswer, pending, onChange } = props;
	const { t } = useMessages(messages);
	const me = useMe();
	const { shown } = useRequest(request);

	const voters = (shown?.answers ?? []).flatMap(({ person, name = "", answer }) =>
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

	const rows = votedRows(input, voters);

	return (
		<Stack align="stretch" className={styles["form"]} data-ask-voted="" gap="medium">
			<VoteLine decide={voteOf(input) ?? "majority"} progress={progress} />
			{input.questions.map(({ label, prompt, options = [] }, index) => {
				const picks = rows[index]?.picks ?? [];
				const written = picks.filter((pick) => !options.some((option) => option.label === pick.answer));

				return (
					<Stack align="stretch" gap="small" key={label}>
						{input.questions.length > 1 ? <div className={styles["prompt"]}>{prompt}</div> : null}
						{[...options.map((option) => option.label), ...written.map((pick) => pick.answer)].map((name) => (
							<div
								className={styles["votedOption"]}
								data-ask-option={name}
								data-picked={mine?.answers[index]?.picked.includes(name) ?? false}
								key={name}
							>
								<span>{name}</span>
								<span className={styles["quiet"]}>
									{picks.find((pick) => pick.answer === name)?.by.join(", ") ?? t("noVotes")}
								</span>
							</div>
						))}
					</Stack>
				);
			})}
			<div className={styles["actions"]}>
				<span />
				<Button data-ask-change="" disabled={!canAnswer || pending} hierarchy="secondary" onClick={onChange}>
					{t("changeVote")}
				</Button>
			</div>
		</Stack>
	);
}
