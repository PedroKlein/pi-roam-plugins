// The details of a question's options: the picture of one, or of all to compare, with who voted for it, a way to pick
// it and a line to the chat about it.
import { Button, IconButton, Input, Tabs } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	ArrowUpwardIcon,
	CheckIcon,
	ErrorLine,
	useAction,
	useHost,
	useMessages,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState } from "react";
import type { AskAnswer, AskInput, Picture } from "../contract.ts";
import { messages } from "../messages.ts";
import { emptyAnswer, withPicked } from "./answers.ts";
import styles from "./ask.module.css";
import { movers, type Spot } from "./details-spot.ts";
import { fill, useFilling } from "./filling.ts";
import { PictureView } from "./picture-view.tsx";
import { useVoters } from "./voters.ts";
import { votedRows } from "./votes.ts";

type Option = NonNullable<AskInput["questions"][number]["options"]>[number];

interface Pictured extends Option {
	readonly index: number;
	readonly picture: Picture;
}

/** The details as a tab beside the chat. */
export function DetailsTab({ session, route }: SidePartProps<Spot>): ReactNode {
	const { value: spot, replace } = route;
	const { request, question, option } = spot;

	useEffect(() => {
		fill(request, { beside: { request, question, option } });

		return () => {
			fill(request, { beside: undefined });
		};
	}, [request, question, option]);

	useEffect(() => {
		movers.set(request, replace);

		return () => {
			movers.delete(request);
		};
	}, [request, replace]);

	return (
		<div className={styles["pane"]} key={question}>
			<Details onSpot={replace} session={session} spot={spot} titled />
		</div>
	);
}

interface Props {
	readonly spot: Spot;
	readonly onSpot: (spot: Spot) => void;
	/** Where a line about an option can go; none for a reader who can't see the conversation. */
	readonly session: SessionId | undefined;
	/** Whether the question's words stand here: a sheet has them as its title. */
	readonly titled?: boolean;
}

export function Details({ spot, onSpot, session, titled = false }: Props): ReactNode {
	const { t } = useMessages(messages);
	const { shown, canAnswer, unavailable } = useRequest(spot.request);
	const filling = useFilling(spot.request);
	const voters = useVoters(shown?.answers);
	const [onlyChanges, setOnlyChanges] = useState(false);
	// The server checked both against the request type.
	const input = shown?.input as AskInput | undefined;
	const mine = (shown?.yourAnswer ?? undefined) as AskAnswer | undefined;
	const question = input?.questions[spot.question];

	const pictured = (question?.options ?? []).flatMap((option, index): Pictured[] =>
		option.picture === undefined ? [] : [{ ...option, index, picture: option.picture }],
	);

	const [first] = pictured;

	if (input === undefined || question === undefined || first === undefined) {
		return unavailable || shown !== undefined ? <p className={styles["quiet"]}>{t("detailsGone")}</p> : null;
	}

	const all = spot.option === "all";
	const one = pictured.find(({ index }) => index === spot.option) ?? first;
	const answer = filling.answer ?? mine ?? emptyAnswer(input);
	const own = answer.answers[spot.question] ?? { picked: [] };
	const canPick = canAnswer && (shown?.youAnswered !== true || filling.again === true);
	const picks = votedRows(input, voters)[spot.question]?.picks ?? [];

	const pick = (label: string) => {
		const others = own.picked.filter((each) => each !== label);
		const labels = question.type === "single" || others.length === own.picked.length ? [label] : [];
		const next = withPicked(question, own, question.type === "single" ? labels : [...others, ...labels]);
		fill(spot.request, { answer: { answers: answer.answers.with(spot.question, next) } });
	};

	const pickButton = ({ label }: Option) => {
		const isPicked = own.picked.includes(label);

		return canPick ? (
			<Button
				aria-pressed={isPicked}
				data-ask-pick={label}
				hierarchy={isPicked ? "secondary" : "primary"}
				onClick={() => {
					pick(label);
				}}
			>
				{isPicked ? <CheckIcon /> : null}
				{t(isPicked ? "picked" : "pick")}
			</Button>
		) : null;
	};

	return (
		<div className={styles["details"]} data-ask-pictures={all ? "all" : one.label}>
			{titled ? <h2 className={styles["detailsTitle"]}>{question.prompt}</h2> : null}
			{pictured.length > 1 ? (
				<Tabs.Root
					onValueChange={(option: Spot["option"]) => {
						onSpot({ ...spot, option });
					}}
					value={all ? "all" : one.index}
				>
					<Tabs.List aria-label={t("options")} className={styles["tabs"]}>
						{pictured.map(({ index, label }) => (
							<Tabs.Tab data-ask-show={index} key={label} value={index}>
								{label}
							</Tabs.Tab>
						))}
						<Tabs.Tab data-ask-show="all" value="all">
							{t("compare")}
						</Tabs.Tab>
					</Tabs.List>
				</Tabs.Root>
			) : null}
			<div className={styles["columns"]} data-all={all}>
				{(all ? pictured : [one]).map((option) => {
					const by = picks.find((each) => each.answer === option.label)?.by ?? [];

					return (
						<section aria-label={option.label} className={styles["column"]} key={option.label}>
							{all ? (
								<div className={styles["columnHead"]}>
									<h3>{option.label}</h3>
									{pickButton(option)}
								</div>
							) : null}
							<PictureView onlyChanges={onlyChanges} onOnlyChanges={setOnlyChanges} picture={option.picture} />
							<div className={styles["columnWords"]}>
								{option.description === undefined ? null : <span>{option.description}</span>}
								{by.length === 0 ? null : <span className={styles["quiet"]}>{t("votes", by.join(", "))}</span>}
							</div>
						</section>
					);
				})}
			</div>
			<div className={styles["detailsFoot"]}>
				{session === undefined || shown?.outcome !== null ? null : (
					<AskLine
						about={(words) =>
							all
								? t("aboutQuestion", question.prompt, words)
								: t("aboutOption", one.label, question.prompt, words)
						}
						conversation={input.conversation}
						session={session}
					/>
				)}
				{all ? null : pickButton(one)}
			</div>
		</div>
	);
}

interface AskLineProps {
	readonly session: SessionId;
	readonly conversation: AskInput["conversation"];
	readonly about: (words: string) => string;
}

/** Sends a line about what is shown to the agent that asked. */
function AskLine({ session, conversation, about }: AskLineProps): ReactNode {
	const { t } = useMessages(messages);
	const host = useHost();
	const action = useAction();
	const [words, setWords] = useState("");
	const [isSent, setIsSent] = useState(false);

	const send = async () => {
		const result = await action.run(async (context) =>
			host.root(async (ctx) => {
				const feed = withTicks(await ctx.get(AgentConversation, { session, conversation }), "send");

				if (feed === undefined) {
					throw new Error(t("explainUnavailable"));
				}

				await feed.submit({ parts: [about(words.trim())], whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context),
		);

		if (result.kind === "done") {
			setWords("");
			setIsSent(true);
		}
	};

	return (
		<form
			className={styles["askLine"]}
			onSubmit={(event) => {
				event.preventDefault();

				if (words.trim() !== "") {
					void send();
				}
			}}
		>
			<div className={styles["follow"]}>
				<Input
					aria-label={t("askForChange")}
					data-ask-line=""
					disabled={action.pending}
					maxLength={2000}
					onValueChange={(next) => {
						setWords(next);
						setIsSent(false);
					}}
					placeholder={t("askForChange")}
					value={words}
				/>
				<IconButton
					aria-label={t("askPi")}
					data-ask-line-send=""
					disabled={action.pending || words.trim() === ""}
					hierarchy="secondary"
					type="submit"
				>
					<ArrowUpwardIcon />
				</IconButton>
			</div>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
			{isSent ? <output className={styles["quiet"]}>{t("askedPi")}</output> : null}
		</form>
	);
}
