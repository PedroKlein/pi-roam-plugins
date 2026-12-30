// A comment's thread: its first words and the newest replies, in a window of its own height that scrolls inside however
// long the thread gets. Earlier replies are fetched when someone asks for them.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { type Line, type Said as SaidWords, THREAD_MAX, type Thread as Words } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./comments.module.css";
import { Face, type People } from "./people.tsx";
import type { AskedMockup, HeldMockup } from "./screen-frame.tsx";
import type { Send } from "./sending.tsx";
import { standingOf, Text } from "./talk.tsx";
import { Write, type Written } from "./write.tsx";

const NEWEST = 10;
const MORE = 30;
const NEAR_END = 40;
const LONG = { text: 600, lines: 10 } as const;

export function Thread({
	line,
	held,
	people,
	pi,
	isGone,
	onClose,
}: {
	readonly line: Line;
	readonly held: HeldMockup;
	readonly people: People;
	readonly pi: Send | undefined;
	/** Whether its part is gone from the screen. */
	readonly isGone: boolean;
	readonly onClose: () => void;
}): ReactNode {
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
			<Said held={held} isWriting={isWriting} line={line} people={people} />
			{isGone ? <small>{t("partGone")}</small> : null}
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
	readonly held: HeldMockup;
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
}: {
	readonly line: Line;
	readonly held: AskedMockup;
	readonly people: People;
	readonly isWriting?: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const { words, isWhole, earlier, isLoading } = useWords(held, line);
	const box = useRef<HTMLDivElement>(null);
	const isAtEnd = useRef(true);
	const fromEnd = useRef<number>(undefined);
	const count = words.last.length;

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
			<Message people={people} said={words.first} />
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
			{words.last.map((said, at) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: its number in the thread, which never changes
				<Message key={words.earlier + at} people={people} said={said} />
			))}
		</div>
	);
}

function Message({ said: { by, text }, people }: { readonly said: SaidWords; readonly people: People }): ReactNode {
	const { t } = useMessages(messages);
	const [isAll, setAll] = useState(false);
	const isLong = text.length > LONG.text || text.split("\n").length > LONG.lines;

	return (
		<div className={styles["said"]} data-said="">
			<Face people={people} who={by} />
			<div>
				<strong>{people.nameOf(by)}</strong>
				<p data-cut={(isLong && !isAll) || undefined}>
					<Text people={people}>{text}</Text>
				</p>
				{isLong && !isAll ? (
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
			</div>
		</div>
	);
}

/** A thread's words as far as they were fetched; its ends, cut short, until then. */
function useWords(held: AskedMockup, line: Line) {
	const { id: comment, count, first, last } = line;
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

	const missing = useEffectEvent(async () => {
		const most = kept === undefined ? NEWEST : count - endOf(kept);

		return most > 0 ? fetched(Math.min(most, THREAD_MAX)) : undefined;
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: again with each reply
	useEffect(() => {
		void missing().then((newest) => {
			if (newest !== undefined) {
				setKept((before) => (before === undefined ? newest : joined(before, newest)));
			}
		});
	}, [count]);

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

function endOf({ earlier, last }: Words): number {
	return 1 + earlier + last.length;
}

/** `newest` after `before`; alone where so much came between that it doesn't reach back to it. */
function joined(before: Words, newest: Words): Words {
	const known = endOf(before) - 1 - newest.earlier;

	return known < 0 ? newest : { ...before, last: [...before.last, ...newest.last.slice(known)] };
}
