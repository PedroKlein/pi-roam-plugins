// A comment's thread: its first words and the newest replies, in a window of its own height that scrolls inside however
// long the thread gets. Earlier replies are fetched when someone asks for them.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { messages } from "../messages.ts";
import { type Line, type Said as SaidWords, THREAD_MAX, type Thread as Words } from "../share/contract.ts";
import { useEscape } from "../share/escape.ts";
import type { People, Room } from "../share/web.tsx";
import styles from "./comments.module.css";
import { Face } from "./people.tsx";
import { useRoom, useWords } from "./room.tsx";
import { standingOf, Text } from "./standing.tsx";
import { Write, type Written } from "./write.tsx";

type Held = Room["talk"];

const NEWEST = 10;
const MORE = 30;
const NEAR_END = 40;
const LONG = { text: 600, lines: 10 } as const;

export function Thread({
	line,
	isGone,
	onClose,
}: {
	readonly line: Line;
	/** Whether its part is gone from the piece. */
	readonly isGone: boolean;
	readonly onClose: () => void;
}): ReactNode {
	const { talk: held, people, pi } = useRoom();
	const words = useWords();
	const { t } = useMessages(messages);
	const action = useAction(held);
	const standing = standingOf(line);
	const isAsked = standing === "asked" || line.asks.some(({ key }) => key === people.me);
	const [isReplying, setReplying] = useState(false);
	const join = held.can.join;
	const isFull = line.count >= THREAD_MAX;
	const isWriting = (isReplying || isAsked) && !isFull;
	const { id: comment } = line;

	const reply = async ({ text, asks, toPi }: Written): Promise<boolean> => {
		if (join === undefined) {
			return false;
		}

		const { kind } = await action.run(async (context) => join.reply({ comment, text, asks: [...asks] }, context));

		if (kind !== "done") {
			return false;
		}

		setReplying(false);

		if (toPi) {
			await pi?.send([comment]);
		}

		return true;
	};

	const resolve = async (): Promise<void> => {
		if (join !== undefined) {
			const resolved = !line.resolved;
			const { kind } = await action.run(async (context) => join.resolve({ comment, resolved }, context));

			if (kind === "done" && resolved) {
				onClose();
			}
		}
	};

	return (
		<>
			<Said held={held} isWriting={isWriting} line={line} onRemoved={onClose} people={people} />
			{isGone ? <small>{words.partGone}</small> : null}
			<Stands held={held} line={line} people={people} />
			<ErrorLine text={action.error ?? pi?.error} />
			{isFull && join !== undefined ? <small>{t("threadFull")}</small> : null}
			{join !== undefined && isWriting ? (
				<Write
					action={t(isAsked ? "answer" : "reply")}
					hint={t(people.others.length > 0 ? "peopleSee" : "whenSent")}
					isPending={action.pending}
					isPiHere={pi !== undefined}
					label={t(isAsked ? "yourAnswer" : "reply")}
					onCancel={
						isAsked
							? undefined
							: () => {
									setReplying(false);
								}
					}
					onWritten={reply}
					people={people}
					placeholder={t(isAsked ? "yourAnswer" : "replyHint")}
				/>
			) : null}
			{join !== undefined && !isWriting ? (
				<div className={styles["acts"]}>
					{isFull ? null : (
						<Button
							hierarchy="secondary"
							onClick={() => {
								setReplying(true);
							}}
						>
							{t("reply")}
						</Button>
					)}
					<Button hierarchy="secondary" onClick={() => void resolve()} pending={action.pending}>
						{t(line.resolved ? "openAgain" : "resolve")}
					</Button>
				</div>
			) : null}
		</>
	);
}

/** Whether Pi knows what was said, and whom the thread waits for. */
function Stands({
	line,
	held,
	people,
}: {
	readonly line: Line;
	readonly held: Held;
	readonly people: People;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const join = held.can.join;

	switch (standingOf(line)) {
		case "unsent": {
			const isKnown = line.wrote.some(({ by }) => by.agent);

			return <small>{t(isKnown ? "partHeard" : "notHeard")}</small>;
		}

		case "waiting": {
			const isMe = line.asks.some(({ key }) => key === people.me);
			const names = line.asks.map(({ name }) => name);
			const last = names.at(-1) ?? "";
			const all = names.length < 2 ? last : t("listed", names.slice(0, -1), last);

			return (
				<>
					<small>
						{isMe ? t("waitsForYou") : t("waitsFor", all)}{" "}
						{join === undefined || isMe ? null : (
							<button
								className={styles["link"]}
								onClick={() =>
									void action.run(async (context) => join.stopWaiting({ comment: line.id }, context))
								}
								type="button"
							>
								{t("dontWait")}
							</button>
						)}
					</small>
					<ErrorLine text={action.error} />
				</>
			);
		}

		case "sent": {
			return <small>{t("piHas")}</small>;
		}

		case "asked":
		case "answered":
		case "resolved": {
			return null;
		}
	}
}

export function Said({
	line,
	held,
	people,
	isWriting = false,
	onRemoved,
}: {
	readonly line: Line;
	readonly held: Held;
	readonly people: People;
	readonly isWriting?: boolean;
	/** The whole comment is gone. Without it, nothing here can be changed. */
	readonly onRemoved?: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { words, isWhole, earlier, isLoading } = useThread(held, line);
	const box = useRef<HTMLDivElement>(null);
	const isAtEnd = useRef(true);
	const fromEnd = useRef<number>(undefined);
	const count = words.last.length;
	const change = isWhole && onRemoved !== undefined ? { held, line, onRemoved } : undefined;

	// biome-ignore lint/correctness/useExhaustiveDependencies: what changes the height, or who shares it
	useLayoutEffect(() => {
		const element = box.current;

		if (element === null) {
			return;
		}

		if (fromEnd.current !== undefined) {
			element.scrollTop = element.scrollHeight - fromEnd.current;
			fromEnd.current = undefined;
		} else if (isAtEnd.current) {
			element.scrollTop = element.scrollHeight;
		}
	}, [count, isWhole, isWriting]);

	return (
		<div
			className={styles["thread"]}
			data-scrolls=""
			data-thread=""
			onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
				isAtEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_END;
			}}
			ref={box}
			// biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys scroll a long thread
			tabIndex={0}
		>
			<Message change={change} isFirst people={people} said={words.first} />
			{words.earlier === 0 ? null : (
				<Button
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						const element = box.current;

						void earlier(() => {
							fromEnd.current = element === null ? undefined : element.scrollHeight - element.scrollTop;
						});
					}}
					pending={isLoading}
				>
					{t("earlier", Math.min(words.earlier, MORE))}
				</Button>
			)}
			{words.last.map((said) => (
				<Message change={change} key={`${String(said.at)} ${said.by.key}`} people={people} said={said} />
			))}
		</div>
	);
}

/** What it takes to change what was said in a comment. */
interface Change {
	readonly held: Held;
	readonly line: Line;
	readonly onRemoved: () => void;
}

function Message({
	said,
	people,
	change,
	isFirst = false,
}: {
	readonly said: SaidWords;
	readonly people: People;
	readonly change: Change | undefined;
	readonly isFirst?: boolean;
}): ReactNode {
	const { by, text, edited } = said;
	const { t } = useMessages(messages);
	const [isAll, setAll] = useState(false);
	const [doing, setDoing] = useState<"editing" | "removing">();
	const isLong = text.length > LONG.text || text.split("\n").length > LONG.lines;

	return (
		<div className={styles["said"]} data-said="">
			<Face people={people} who={by} />
			<div>
				<div className={styles["by"]}>
					<strong>{people.nameOf(by)}</strong>
					{edited === undefined ? null : <small>{t("edited")}</small>}
				</div>
				{change !== undefined && doing === "editing" ? (
					<Editing
						{...change}
						onDone={() => {
							setDoing(undefined);
						}}
						people={people}
						said={said}
					/>
				) : (
					<p data-cut={(isLong && !isAll) || undefined}>
						<Text people={people}>{text}</Text>
					</p>
				)}
				{change !== undefined && doing === "removing" ? (
					<Removing
						{...change}
						isFirst={isFirst}
						onKeep={() => {
							setDoing(undefined);
						}}
						said={said}
					/>
				) : null}
				{isLong && !isAll && doing !== "editing" ? (
					<button
						className={styles["link"]}
						onClick={() => {
							setAll(true);
						}}
						type="button"
					>
						{t("showAllOfIt")}
					</button>
				) : null}
				{change === undefined || doing !== undefined ? null : (
					<Own {...change} isFirst={isFirst} me={people.me} onDo={setDoing} said={said} />
				)}
			</div>
		</div>
	);
}

/** What one may do with it: change one's own words, and remove them, or anyone's for who may change the artifact. */
function Own({
	held: { can },
	line,
	said: { by },
	me,
	isFirst,
	onDo,
}: Change & {
	readonly said: SaidWords;
	readonly me: string;
	readonly isFirst: boolean;
	readonly onDo: (what: "editing" | "removing") => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const isOwn = can.join !== undefined && by.key === me;
	const mayTakeBack = isOwn && (!isFirst || line.wrote.length === 1);

	const link = (what: "editing" | "removing", name: string): ReactNode => (
		<button
			className={styles["link"]}
			onClick={() => {
				onDo(what);
			}}
			type="button"
		>
			{name}
		</button>
	);

	return (
		<span className={styles["own"]}>
			{isOwn ? link("editing", t("edit")) : null}
			{can.edit !== undefined || mayTakeBack ? link("removing", t("remove")) : null}
		</span>
	);
}

function Editing({
	held,
	line,
	said: { at, text },
	people,
	onDone,
}: Change & { readonly said: SaidWords; readonly people: People; readonly onDone: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { join } = held.can;
	useEscape(onDone);

	const save = async (written: Written): Promise<boolean> => {
		if (join === undefined) {
			return false;
		}

		const change = { comment: line.id, at, text: written.text };
		const isSame = written.text === text;

		if (isSame || (await action.run(async (context) => join.change(change, context))).kind === "done") {
			onDone();
		}

		return false;
	};

	return (
		<div className={styles["change"]}>
			<Write
				action={t("save")}
				hint={line.heard ? t("piAgain") : undefined}
				isPending={action.pending}
				isPiHere={false}
				label={t("edit")}
				onCancel={onDone}
				onWritten={save}
				people={{ ...people, others: [] }}
				placeholder=""
				written={text}
			/>
			<ErrorLine text={action.error} />
		</div>
	);
}

function Removing({
	held,
	line,
	said: { at },
	isFirst,
	onRemoved,
	onKeep,
}: Change & { readonly said: SaidWords; readonly isFirst: boolean; readonly onKeep: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { join, edit } = held.can;
	useEscape(onKeep);

	const remove = async (): Promise<void> => {
		const one = { comment: line.id, at };
		const { kind } = await action.run(async (context) => (edit?.remove ?? join?.takeBack)?.(one, context));

		if (kind === "done" && isFirst) {
			onRemoved();
		}
	};

	return (
		<div className={styles["change"]}>
			<small>{isFirst ? t("removeComment", line.count - 1) : t("removeReply")}</small>
			<ErrorLine text={action.error} />
			<div className={styles["acts"]} data-end="">
				<Button density="compact" hierarchy="secondary" onClick={onKeep}>
					{t("keep")}
				</Button>
				<Button density="compact" onClick={() => void remove()} pending={action.pending}>
					{t("remove")}
				</Button>
			</div>
		</div>
	);
}

/** A thread's words as far as they were fetched; its ends, cut short, until then. */
function useThread(held: Held, line: Line) {
	const { id: comment, count, first, last, edited } = line;
	const action = useAction(held);
	const [kept, setKept] = useState<Words>();

	const fetched = async (most: number, before?: number): Promise<Words | undefined> => {
		const read = held.can.read;

		if (read === undefined) {
			return undefined;
		}

		const got = await action.overlap(async (context) =>
			read.thread({ comment, last: most, ...(before === undefined ? {} : { before }) }, context),
		);

		return got.kind === "done" ? got.value : undefined;
	};

	const shown = useEffectEvent(async () => fetched(Math.max(NEWEST, count - 1 - (kept?.earlier ?? count))));

	// biome-ignore lint/correctness/useExhaustiveDependencies: again with whatever is said, changed or removed
	useEffect(() => {
		let isOld = false;

		void shown().then((words) => {
			if (words !== undefined && !isOld) {
				setKept(words);
			}
		});

		return () => {
			isOld = true;
		};
	}, [count, last.at, edited]);

	return {
		words: kept ?? { first, earlier: Math.max(0, count - 2), last: count === 1 ? [] : [last] },
		isWhole: kept !== undefined,
		isLoading: action.pending,
		earlier: async (onLoaded: () => void): Promise<void> => {
			const older = kept === undefined ? undefined : await fetched(MORE, 1 + kept.earlier);

			if (older !== undefined) {
				onLoaded();

				setKept((now) =>
					now === undefined ? now : { ...now, earlier: older.earlier, last: [...older.last, ...now.last] },
				);
			}
		},
	};
}
