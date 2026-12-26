// Quick capture: a paper over whatever page shows, from one shortcut, and a line that says where the words went.
import { Button, Modal } from "@earendil-works/elanor-react";
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	type Command,
	command,
	EditSquareIcon,
	ErrorLine,
	Menu,
	pageHold,
	useAction,
	useCommand,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import type { Drawer, Kept } from "../contract.ts";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import styles from "./capture.module.css";
import { dayName, daysAfter, mondayAfter, useToday } from "./days.ts";
import { type DeskHere, useDesk } from "./desk-here.ts";
import { useFresh, useKeep } from "./keep.ts";
import paper from "./notes.module.css";

const TOLD_MS = 8000;

const WriteDown: Command = {
	id: adhdPlugin.id("write-down"),
	title: messages.message("writeDown"),
	icon: EditSquareIcon,
	keys: [
		{ key: "mod+shift+k", platform: "mac" },
		{ key: "mod+alt+k", platform: "other" },
	],
};

/** Puts quick capture on every page. */
export function quickCapture(self: FacetSelf): void {
	command(self, WriteDown);
	pageHold(self, Capture);
}

function Capture(): ReactNode {
	const [isOpen, setOpen] = useState(false);
	const fresh = useFresh();
	const desk = useDesk();
	const kept = fresh?.isTold === true ? desk?.all.find(({ id }) => id === fresh.id) : undefined;

	useCommand(WriteDown, () => {
		setOpen(true);
	});

	return (
		<>
			{isOpen ? (
				<Paper
					close={() => {
						setOpen(false);
					}}
				/>
			) : null}
			{fresh === undefined || kept === undefined || desk === undefined ? null : (
				<Told desk={desk} isSorting={fresh.isSorting} kept={kept} key={fresh.id} />
			)}
		</>
	);
}

function Paper({ close }: { readonly close: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const keep = useKeep(true);
	const keeping = useAction();

	const submit = async () => {
		if (keep === undefined || text.trim() === "") {
			return;
		}

		const done = await keeping.run(async (context) => keep(text.trim(), context));

		if (done.kind === "done") {
			close();
		}
	};

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport className={styles["viewport"]}>
					<Modal.Popup
						aria-label={t("writeDown")}
						className={`${paper["paper"] ?? ""} ${styles["paper"] ?? ""}`}
						data-capture=""
					>
						<textarea
							aria-label={t("writeAnything")}
							maxLength={10_000}
							onChange={(event) => {
								setText(event.currentTarget.value);
							}}
							onKeyDown={(event) => {
								if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
									event.preventDefault();
									void submit();
								}
							}}
							placeholder={t("writeAnything")}
							rows={1}
							value={text}
						/>
						<ErrorLine text={keeping.error} />
						<p>
							<kbd>Enter</kbd> {t("keeps")}
						</p>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

interface ToldProps {
	readonly desk: DeskHere;
	readonly kept: Kept;
	readonly isSorting: boolean;
}

function Told({ desk, kept, isSorting }: ToldProps): ReactNode {
	const { t } = useMessages(messages);
	const [isOver, setOver] = useState(false);
	const [isUnder, setUnder] = useState(false);
	const undoing = useAction();
	const menu = usePopup();

	useEffect(() => {
		if (isSorting || isUnder || menu.open) {
			return undefined;
		}

		const timer = setTimeout(() => {
			setOver(true);
		}, TOLD_MS);

		return () => {
			clearTimeout(timer);
		};
	}, [isSorting, isUnder, menu.open]);

	return isOver ? null : (
		<output
			className={styles["told"]}
			data-told={isSorting ? "sorting" : kept.drawer}
			onPointerEnter={() => {
				setUnder(true);
			}}
			onPointerLeave={() => {
				setUnder(false);
			}}
		>
			<CheckIcon />
			<span>{isSorting ? t("sorting") : <Where kept={kept} />}</span>
			<Menu.Root popup={menu}>
				<Menu.Trigger
					render={
						<Button density="compact" hierarchy="tertiary">
							{t("change")}
						</Button>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" side="top" sideOffset={8}>
						<Menu.Popup>
							<Elsewhere desk={desk} kept={kept} />
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			<Button
				density="compact"
				hierarchy="tertiary"
				onClick={() => void undoing.run(async (context) => desk.send.remove({ id: kept.id }, context))}
				pending={undoing.pending}
			>
				{t("undo")}
			</Button>
		</output>
	);
}

function Where({ kept: { drawer, day, from } }: { readonly kept: Kept }): ReactNode {
	const { t, locale } = useMessages(messages);
	const now = useToday();

	switch (drawer) {
		case "unsorted":
			return t("keptUnsorted");
		case "todo":
			return day === null ? (
				<>
					{t("keptIn")} <b>{t("todo")}</b>
				</>
			) : (
				<>
					{t("keptFor")} <b>{day === daysAfter(now, 1) ? t("tomorrow") : dayName(day, now, locale)}</b>
				</>
			);
		case "remember":
			return (
				<>
					{t("keptIn")} <b>{t("remember")}</b>
				</>
			);
		case "message":
		case "note":
			return (
				<>
					{t("nextIn")} <b>{from?.name}</b>
				</>
			);
	}
}

/** The other places for something just written down. */
function Elsewhere({ desk, kept }: Omit<ToldProps, "isSorting">): ReactNode {
	const { t, locale } = useMessages(messages);
	const moving = useAction();
	const now = useToday();
	const tomorrow = daysAfter(now, 1);
	const monday = mondayAfter(now);

	const move = (drawer: Drawer, day: string | null) => () =>
		void moving.run(async (context) => desk.send.move({ id: kept.id, drawer, day }, context));

	return (
		<>
			<Menu.Item onClick={move("todo", null)}>{t("todo")}</Menu.Item>
			<Menu.Item onClick={move("todo", tomorrow)}>{t("tomorrow")}</Menu.Item>
			{monday === tomorrow ? null : (
				<Menu.Item onClick={move("todo", monday)}>{dayName(monday, now, locale)}</Menu.Item>
			)}
			<Menu.Item onClick={move("remember", null)}>{t("remember")}</Menu.Item>
			{kept.from === null ? null : (
				<Menu.Item onClick={move("message", null)}>{t("nextMessageIn", kept.from.name)}</Menu.Item>
			)}
		</>
	);
}
