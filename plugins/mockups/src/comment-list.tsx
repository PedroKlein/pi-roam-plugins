// Every comment on a mockup, by where it stands, and the way to send the ticked ones to Pi together.
import { Button, Checkbox, IconButton, Input } from "@earendil-works/elanor-react";
import { ArrowBackIcon, CheckIcon, ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Line } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./comment-list.module.css";
import { CommentIcon } from "./icons.tsx";
import type { People } from "./people.tsx";
import type { HeldMockup } from "./screen-frame.tsx";
import type { Send } from "./sending.tsx";
import { type Standing, standingOf, Text, useTicks } from "./talk.tsx";

type Filter = "open" | "you" | "resolved";

const GROUPS = [
	["unsent", "groupUnsent"],
	["waiting", "groupWaiting"],
	["asked", "groupAsked"],
	["sent", "groupSent"],
	["answered", "groupAnswered"],
] as const satisfies readonly (readonly [Standing, string])[];

const NONE = { open: "noComments", you: "nobodyWaits", resolved: "noneResolved" } as const;

interface ListProps {
	readonly held: HeldMockup;
	readonly people: People;
	readonly pi: Send | undefined;
	/** The comment whose thread shows. */
	readonly open: string | undefined;
	readonly onOpen: (comment: string) => void;
}

export function openCount(comments: readonly Line[]): number {
	return comments.filter(({ resolved }) => !resolved).length;
}

export function CommentList({ held, people, pi, open, onOpen }: ListProps): ReactNode {
	const { t } = useMessages(messages);
	const { comments } = held.data;
	const [filter, setFilter] = useState<Filter>("open");
	const { ticked, tick } = useTicks(comments, people.me);
	const standing = Map.groupBy(comments, standingOf);
	const unsent = standing.get("unsent") ?? [];
	const asked = comments.filter(({ resolved, asks }) => !resolved && asks.some(({ key }) => key === people.me));
	const byPi = standing.get("asked") ?? [];
	const resolved = standing.get("resolved") ?? [];

	const groups = {
		open: GROUPS.map(([each, name]) => ({ name, lines: standing.get(each) ?? [] })),
		you: [
			{ name: "groupForYou", lines: asked },
			{ name: "groupAsked", lines: byPi },
		],
		resolved: [{ name: "groupResolved", lines: resolved }],
	} as const;

	const shown = groups[filter].filter(({ lines }) => lines.length > 0);

	const filters = [
		["open", t("openOnes", openCount(comments))],
		["you", t("forYou", asked.length + byPi.length)],
		["resolved", t("resolvedOnes", resolved.length)],
	] as const;

	return (
		<div className={styles["list"]} data-comments="">
			<div className={styles["filters"]}>
				{filters.map(([each, name]) => (
					<button
						aria-pressed={each === filter}
						key={each}
						onClick={() => {
							setFilter(each);
						}}
						type="button"
					>
						{name}
					</button>
				))}
			</div>
			<div className={styles["groups"]}>
				{shown.length === 0 ? (
					<p className={styles["none"]}>
						{t(filter === "open" && comments.length > 0 ? "nothingOpen" : NONE[filter])}
					</p>
				) : null}
				{shown.map(({ name, lines }) => (
					<section key={name}>
						<h3>{t(name)}</h3>
						<ul>
							{lines.map((line) => (
								<Row
									held={held}
									isOpen={line.id === open}
									key={line.id}
									line={line}
									onOpen={onOpen}
									people={people}
									tick={
										pi !== undefined && standingOf(line) === "unsent"
											? {
													isOn: ticked.includes(line.id),
													set: (isOn) => {
														tick(line.id, isOn);
													},
												}
											: undefined
									}
								/>
							))}
						</ul>
					</section>
				))}
			</div>
			{filter === "open" && unsent.length > 0 && pi !== undefined ? <Foot pi={pi} ticked={ticked} /> : null}
		</div>
	);
}

function Row({
	line,
	held,
	people,
	isOpen,
	tick,
	onOpen,
}: {
	readonly line: Line;
	readonly held: HeldMockup;
	readonly people: People;
	readonly isOpen: boolean;
	/** Only for a comment that can be sent. */
	readonly tick: { readonly isOn: boolean; readonly set: (isOn: boolean) => void } | undefined;
	readonly onOpen: (comment: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { id, part, first, last, count } = line;
	const screen = held.data.screens.find((each) => each.id === line.screen);
	const where = t("partOn", part.name || t("wholeScreen"), screen?.option ?? screen?.title ?? "");
	const standing = standingOf(line);

	return (
		<li data-open={isOpen || undefined}>
			{tick === undefined ? (
				<span aria-hidden="true" className={styles["mark"]}>
					<Mark standing={standing} />
				</span>
			) : (
				<Checkbox.Root
					aria-label={t("sendOne", where)}
					checked={tick.isOn}
					className={styles["tick"]}
					onCheckedChange={tick.set}
				>
					<Checkbox.Indicator />
				</Checkbox.Root>
			)}
			<button
				data-row={id}
				onClick={() => {
					onOpen(id);
				}}
				type="button"
			>
				<small>
					{where}
					{count > 2 ? ` · ${t("replies", count - 1)}` : ""}
				</small>
				<span>
					<strong>{people.nameOf(first.by)}</strong> <Text people={people}>{first.text}</Text>
				</span>
				{count === 1 ? null : (
					<span data-last="">
						<strong>{people.nameOf(last.by)}</strong> <Text people={people}>{last.text}</Text>
					</span>
				)}
			</button>
		</li>
	);
}

function Foot({ pi, ticked }: { readonly pi: Send; readonly ticked: readonly string[] }): ReactNode {
	const { t } = useMessages(messages);
	const [words, setWords] = useState("");
	const isNone = ticked.length === 0;

	const send = async (): Promise<void> => {
		if (!isNone && !pi.isPending && (await pi.send(ticked, words))) {
			setWords("");
		}
	};

	return (
		<form
			className={styles["foot"]}
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			<ErrorLine text={pi.error} />
			<Input
				aria-label={t("anythingToAdd")}
				maxLength={4000}
				onValueChange={setWords}
				placeholder={t("anythingToAdd")}
				value={words}
			/>
			<Button data-send-comments="" disabled={isNone} hierarchy="primary" pending={pi.isPending} type="submit">
				{isNone ? t("tickSome") : t("sendToPi", ticked.length)}
			</Button>
		</form>
	);
}

/** The list over the whole view, where there is no room for it beside the canvas. */
export function CommentsPage({ onBack, ...list }: ListProps & { readonly onBack: () => void }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["page"]}>
			<header>
				<IconButton aria-label={t("back")} hierarchy="tertiary" onClick={onBack}>
					<ArrowBackIcon />
				</IconButton>
				<strong className={styles["title"]}>{t("commentsOn", list.held.data.name)}</strong>
			</header>
			<CommentList {...list} />
		</div>
	);
}

function Mark({ standing }: { readonly standing: ReturnType<typeof standingOf> }): ReactNode {
	if (standing === "sent") {
		return <i />;
	}

	return standing === "answered" || standing === "resolved" ? <CheckIcon /> : <CommentIcon />;
}

/** Opens `CommentsPage`; nothing on a mockup without comments. */
export function CommentsButton({
	held,
	onPress,
}: {
	readonly held: HeldMockup;
	readonly onPress: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { comments } = held.data;
	const count = openCount(comments);

	return comments.length === 0 ? null : (
		<Button
			aria-label={t("commentsHere", count)}
			data-list-comments=""
			hierarchy="secondary"
			iconStart={<CommentIcon />}
			onClick={onPress}
		>
			{String(count)}
		</Button>
	);
}
