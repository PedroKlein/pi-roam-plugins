// Branches side by side: what each did after the last message they share, what came of it and what it cost.
import { Button, Modal } from "@earendil-works/elanor-react";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, Menu, Sentence, slot, useAction, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import type { Description } from "../contract.ts";
import type { ChatTree, Move } from "./chat-tree.ts";
import styles from "./tree.module.css";
import { type Node, treeOf } from "./tree.ts";
import { saidBy, useWords, type Words } from "./words.ts";

const COLUMNS_MAX = 3;

/** What was written of a branch as it stood, so that opening the view again costs nothing. */
const written = new Map<string, Description>();

interface CompareProps {
	readonly chat: ChatTree;
	readonly move: Move;
	readonly with: ConversationKey;
	readonly onLeave: (leaves: boolean) => void;
	readonly onClose: () => void;
}

export function Compare({ chat, move, with: other, onLeave, onClose }: CompareProps): ReactNode {
	const t = useWords();
	const popup = usePopup();
	const [picked, setPicked] = useState<readonly ConversationKey[]>([chat.main, other]);
	const paths = picked.map((conversation) => treeOf(chat.branches, conversation).path);
	const [first = []] = paths;
	const shared = first.filter((node) => paths.every((path) => path.some((each) => isSame(each, node))));
	const last = shared.at(-1);
	const more = chat.branches.filter(({ conversation, turns }) => turns.length > 0 && !picked.includes(conversation));

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport>
					<Modal.Popup className={styles["wide"]} data-tree-compare="">
						<div className={styles["compare"]}>
							<div className={styles["compareHead"]}>
								<div>
									<Modal.Title>{t("compareTitle")}</Modal.Title>
									<span className={styles["quiet"]}>
										{last === undefined ? (
											t("partFromStart")
										) : (
											<Sentence
												slots={[<b key="message">{saidBy(last, t)}</b>]}
												text={t("partAfter", slot(0))}
											/>
										)}
									</span>
								</div>
								{more.length === 0 || picked.length >= COLUMNS_MAX ? null : (
									<Menu.Root popup={popup}>
										<Menu.Trigger render={<Button hierarchy="tertiary">{t("addBranch")}</Button>} />
										<Menu.Portal>
											<Menu.Positioner align="end" sideOffset={2}>
												<Menu.Popup>
													{more.map(({ conversation, name, turns: [turn] }) => (
														<Menu.Item
															key={conversation}
															onClick={() => {
																setPicked([...picked, conversation]);
															}}
														>
															{name ?? turn?.said}
														</Menu.Item>
													))}
												</Menu.Popup>
											</Menu.Positioner>
										</Menu.Portal>
									</Menu.Root>
								)}
								<Button hierarchy="tertiary" onClick={onClose}>
									{t("close")}
								</Button>
							</div>
							<div className={styles["columns"]}>
								{picked.map((conversation, index) => (
									<Column
										chat={chat}
										conversation={conversation}
										key={conversation}
										move={move}
										onClose={onClose}
										onLeave={onLeave}
										others={picked.filter((each) => each !== conversation)}
										own={(paths[index] ?? []).filter(
											(node) => node.turn !== undefined && !shared.some((each) => isSame(each, node)),
										)}
									/>
								))}
							</div>
						</div>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

const isSame = (a: Node, b: Node): boolean => a.turn !== undefined && a.turn.entry === b.turn?.entry;

interface ColumnProps extends Omit<CompareProps, "with"> {
	readonly conversation: ConversationKey;
	readonly others: readonly ConversationKey[];
	/** The messages the branch adds to what all of them share. */
	readonly own: readonly Node[];
}

function Column({ chat, move, conversation, others, own, onLeave, onClose }: ColumnProps): ReactNode {
	const t = useWords();
	const { session, main, branches, held } = chat;
	const going = useAction(held);
	const isHere = conversation === main;
	const [start] = own;
	const name = branches.find((branch) => branch.conversation === conversation)?.name;
	const key = [session, conversation, ...others, start?.turn?.entry, own.at(-1)?.turn?.answeredAt].join(" ");
	const { cost, files } = useMeasure(chat, conversation, others, key);

	const goOn = async () => {
		onLeave(true);
		const { kind } = await going.run(async (context) => move.to(conversation, context));

		if (kind === "done") {
			onClose();
		} else {
			onLeave(false);
		}
	};

	const bring = async () => {
		const { kind } = await going.run(async (context) =>
			held.can.configure?.summarize({ left: conversation, to: main }, context),
		);

		if (kind === "done") {
			onClose();
		}
	};

	return (
		<article data-here={isHere} data-tree-column={conversation}>
			<div className={styles["columnHead"]}>
				<h3>{start === undefined ? t("newBranch") : saidBy(start, t)}</h3>
				{isHere || name !== undefined ? (
					<span className={styles["tag"]}>{isHere ? t("youAreHere") : name}</span>
				) : null}
			</div>
			<dl className={styles["measures"]}>
				<Measure label={t("messages", own.length)} value={String(own.length)} />
				<Measure label={t("cost")} value={cost === undefined ? "…" : t("dollars", cost)} />
				<Measure
					label={t("filesWritten", files?.length ?? 0)}
					title={files?.join("\n")}
					value={String(files?.length ?? "…")}
				/>
			</dl>
			{start === undefined ? (
				<p className={styles["quiet"]}>{t("nothingYet")}</p>
			) : (
				<Described chat={chat} conversation={conversation} key={key} others={others} stamp={key} />
			)}
			{isHere ? null : (
				<div className={styles["columnFoot"]}>
					<Button disabled={going.pending} onClick={() => void goOn()}>
						{t("goOnHere")}
					</Button>
					<Button hierarchy="tertiary" onClick={() => void bring()} pending={going.pending}>
						{t("bringItsSummary")}
					</Button>
				</div>
			)}
			{going.error === undefined ? null : <ErrorLine text={going.error} />}
		</article>
	);
}

function Measure({
	label,
	value,
	title,
}: {
	readonly label: string;
	readonly value: string;
	readonly title?: string | undefined;
}): ReactNode {
	return (
		<div title={title}>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	);
}

interface DescribedProps {
	readonly chat: ChatTree;
	readonly conversation: ConversationKey;
	readonly others: readonly ConversationKey[];
	readonly stamp: string;
}

function Described({ chat: { held }, conversation, others, stamp }: DescribedProps): ReactNode {
	const t = useWords();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { run, pending, error } = useAction(held);
	const [said, setSaid] = useState(written.get(stamp));

	const [round, setRound] = useState(0);

	const ask = useEffectEvent(async (_round: number) => {
		const asked = await run(async (context) =>
			held.can.configure?.describe({ conversation, others: [...others] }, context),
		);

		if (asked.kind === "done" && asked.value !== undefined) {
			written.set(stamp, asked.value);
		}

		return written.get(stamp);
	});

	useEffect(() => {
		if (said === undefined) {
			void ask(round).then(setSaid);
		}
	}, [said, round]);

	return (
		<>
			{said === undefined ? null : (
				<>
					<Lines lines={said.did} t={t} title={t("didTitle")} />
					<Lines lines={said.result} t={t} title={t("resultTitle")} />
					<Lines lines={said.open} t={t} title={t("openTitle")} />
				</>
			)}
			{pending ? <p className={styles["quiet"]}>{t("writing")}</p> : null}
			{error === undefined ? null : <ErrorLine text={error} />}
			{pending ? null : (
				<div className={styles["written"]}>
					{said === undefined ? null : <span>{t("writtenBy", said.model, t("dollars", said.cost))}</span>}
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							written.delete(stamp);
							setSaid(undefined);
							setRound(round + 1);
						}}
					>
						{t("writeAgain")}
					</Button>
				</div>
			)}
		</>
	);
}

function Lines({
	title,
	lines,
	t,
}: {
	readonly title: string;
	readonly lines: readonly string[];
	readonly t: Words;
}): ReactNode {
	return (
		<section>
			<h4>{title}</h4>
			{lines.length === 0 ? (
				<p className={styles["quiet"]}>{t("nothingOpen")}</p>
			) : (
				<ul>
					{lines.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			)}
		</section>
	);
}

function useMeasure(
	{ held }: ChatTree,
	conversation: ConversationKey,
	others: readonly ConversationKey[],
	stamp: string,
): { readonly cost?: number; readonly files?: readonly string[] } {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { run } = useAction(held);
	const [measured, setMeasured] = useState<{ cost: number; files: readonly string[] }>();

	const ask = useEffectEvent(async (_stamp: string) => {
		const asked = await run(async (context) =>
			held.can.read?.measure({ conversation, others: [...others] }, context),
		);

		return asked.kind === "done" ? asked.value : undefined;
	});

	useEffect(() => {
		void ask(stamp).then(setMeasured);
	}, [stamp]);

	return measured ?? {};
}
