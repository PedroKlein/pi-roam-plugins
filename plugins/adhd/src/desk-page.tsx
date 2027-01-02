// The Desk over whatever page shows: everything the person kept. What is being done now, what is next and what comes
// back, what to remember, and what waits in sessions.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ChevronRightIcon,
	CloseIcon,
	ErrorLine,
	plugin,
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	useNarrowViewport,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import type { Kept } from "../contract.ts";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import { dayName, daysAfter, useToday } from "./days.ts";
import styles from "./desk.module.css";
import { type DeskHere, useDesk } from "./desk-here.ts";
import { useAsked } from "./focus-here.ts";
import { useFresh, useKeep } from "./keep.ts";
import { Count } from "./note-acts.tsx";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";
import { DeskMenu, Now, Row } from "./todo.tsx";

const REMEMBER_SHOWN = 4;
const ROW = ["info", "activity"] as const;

const DOING = {
	working: "working",
	none: "piIsDoneShort",
	failed: "waitsForYou",
	"needs-you": "waitsForYou",
} as const;

/** Where the Desk shows. */
export const DeskModalRoute = plugin(adhdPlugin.name).modalRoute("desk");

/** The Desk. */
export function DeskPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const { ref } = useOverlayCommandScope();
	const desk = useDesk();
	const all = desk === undefined ? null : <All desk={desk} />;

	if (narrow) {
		return (
			<SheetFrame onClose={close} title={t("desk")}>
				{all}
			</SheetFrame>
		);
	}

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
				<Modal.Viewport>
					<Modal.Popup className={styles["desk"]} ref={ref}>
						<header className={styles["head"]}>
							<Modal.Title>{t("desk")}</Modal.Title>
							<small>{t("onlyYou")}</small>
							<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
								<CloseIcon />
							</Modal.Close>
						</header>
						{all}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

function All({ desk }: { readonly desk: DeskHere }): ReactNode {
	const { t } = useMessages(messages);
	const { all, unsorted, now, next, coming, remember, waiting, done } = desk;
	const requests = useAsked();

	return (
		<div className={styles["page"]} data-desk="">
			<Write />
			{unsorted.length === 0 ? null : (
				<ul className={styles["unsorted"]}>
					{unsorted.map((kept) => (
						<Unsorted desk={desk} kept={kept} key={kept.id} />
					))}
				</ul>
			)}
			{all.length === 0 ? <p className={styles["empty"]}>{t("noDesk")}</p> : null}
			<div className={styles["sides"]}>
				<div className={styles["side"]}>
					{now === undefined ? null : <Now desk={desk} key={now.id} kept={now} />}
					<Section count={next.length} title={t("nextTodos")}>
						<ul className={styles["list"]}>
							{next.map((kept) => (
								<Row desk={desk} kept={kept} key={kept.id} />
							))}
						</ul>
					</Section>
					<Section count={coming.length} title={t("comingBack")}>
						<ul className={styles["list"]}>
							{coming.map((kept) => (
								<Coming desk={desk} kept={kept} key={kept.id} />
							))}
						</ul>
					</Section>
					{done.length === 0 ? null : (
						<details className={styles["done"]}>
							<summary>
								<ChevronRightIcon />
								{t("doneThisWeek")} <span>{done.length}</span>
							</summary>
							<ul className={styles["list"]}>
								{done.map((kept) => (
									<Row desk={desk} kept={kept} key={kept.id} />
								))}
							</ul>
						</details>
					)}
				</div>
				{remember.length + waiting.size === 0 ? null : (
					<div className={styles["side"]}>
						<Section count={remember.length} title={t("remember")}>
							<Wall desk={desk} />
						</Section>
						<Section count={waiting.size} title={t("waiting")}>
							<ul className={styles["list"]}>
								{[...waiting].map(([session, kept]) => (
									<InSession
										desk={desk}
										isAsking={requests.some(({ workspace }) => workspace === session)}
										kept={kept}
										key={session}
										session={session}
									/>
								))}
							</ul>
						</Section>
					</div>
				)}
			</div>
		</div>
	);
}

function Section(props: { readonly title: string; readonly count: number; readonly children: ReactNode }): ReactNode {
	const { title, count, children } = props;

	return count === 0 ? null : (
		<section>
			<h2>
				{title} <span>{count}</span>
			</h2>
			{children}
		</section>
	);
}

function Write(): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const keep = useKeep(false);
	const keeping = useAction();
	const isBlank = text.trim() === "";

	const submit = async () => {
		const done = await keeping.run(async (context) => keep?.(text.trim(), context));

		if (done.kind === "done") {
			setText("");
		}
	};

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (!isBlank) {
					void submit();
				}
			}}
		>
			<div className={styles["write"]}>
				<input
					aria-label={t("writeAnything")}
					data-desk-write=""
					maxLength={10_000}
					onChange={(event) => {
						setText(event.currentTarget.value);
					}}
					placeholder={t("writeAnything")}
					value={text}
				/>
				<IconButton
					aria-label={t("add")}
					disabled={isBlank || keeping.pending || keep === undefined}
					hierarchy="tertiary"
					type="submit"
				>
					<AddIcon />
				</IconButton>
			</div>
			<ErrorLine text={keeping.error} />
		</form>
	);
}

interface KeptProps {
	readonly desk: DeskHere;
	readonly kept: Kept;
}

function Unsorted({ desk: { send }, kept: { id, parts } }: KeptProps): ReactNode {
	const { t } = useMessages(messages);
	const fresh = useFresh();
	const acting = useAction();
	const isSorting = fresh?.id === id && fresh.isSorting;

	const act = (change: (context: Context) => Promise<null>) => () => void acting.run(change);

	return (
		<li data-unsorted={isSorting ? "sorting" : ""}>
			<p>{textOf(parts)}</p>
			<ErrorLine text={acting.error} />
			{isSorting ? (
				<small>{t("sortingShort")}</small>
			) : (
				<span className={styles["acts"]}>
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={act(async (context) => send.move({ id, drawer: "todo", day: null }, context))}
					>
						{t("todo")}
					</Button>
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={act(async (context) => send.move({ id, drawer: "remember", day: null }, context))}
					>
						{t("remember")}
					</Button>
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={act(async (context) => send.remove({ id }, context))}
					>
						{t("remove")}
					</Button>
				</span>
			)}
		</li>
	);
}

function Coming({ desk, kept }: KeptProps): ReactNode {
	const { t, locale } = useMessages(messages);
	const today = useToday();
	const acting = useAction();
	const day = kept.day ?? today;

	return (
		<li className={styles["row"]} data-coming={day}>
			<time dateTime={day}>{day === daysAfter(today, 1) ? t("tomorrow") : dayName(day, today, locale)}</time>
			<div className={styles["said"]}>
				<p>{textOf(kept.parts)}</p>
				<ErrorLine text={acting.error} />
			</div>
			<DeskMenu acting={acting} desk={desk} kept={kept} />
		</li>
	);
}

function Wall({ desk }: { readonly desk: DeskHere }): ReactNode {
	const { t } = useMessages(messages);
	const [isWhole, setWhole] = useState(false);
	const { remember } = desk;
	const hasMore = remember.length > REMEMBER_SHOWN;

	return (
		<>
			<div className={styles["wall"]}>
				{(isWhole ? remember : remember.slice(0, REMEMBER_SHOWN)).map((kept) => (
					<Remembered desk={desk} kept={kept} key={kept.id} />
				))}
			</div>
			{hasMore && !isWhole ? (
				<Button
					data-remember-all=""
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setWhole(true);
					}}
				>
					{t("all", remember.length)}
				</Button>
			) : null}
		</>
	);
}

function Remembered({ desk, kept }: KeptProps): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const { from } = kept;

	return (
		<div className={`${paper["paper"] ?? ""} ${paper["sticky"] ?? ""}`} data-remember="">
			<p>{textOf(kept.parts)}</p>
			<ErrorLine text={acting.error} />
			<span className={paper["stickyFoot"]}>
				{from === null ? (
					<TimeAgo at={kept.keptAt} />
				) : (
					<span className={styles["cut"]}>{t("fromSession", from.name, "")}</span>
				)}
				<DeskMenu acting={acting} desk={desk} kept={kept} />
			</span>
		</div>
	);
}

function InSession(props: {
	readonly desk: DeskHere;
	readonly session: SessionId;
	/** Whether something there waits for the person's answer, which a session's own activity doesn't tell. */
	readonly isAsking: boolean;
	readonly kept: readonly Kept[];
}): ReactNode {
	const { desk, session, isAsking, kept } = props;
	const { t } = useMessages(messages);
	const links = useLinks();
	const own = useWorkspace(session, ROW);
	const taking = useAction();
	const name = own.kind === "ready" ? own.held.data.info.name : (kept[0]?.from?.name ?? "");

	const takeOut = async (context: Context) => {
		for (const { id } of kept) {
			await desk.send.move({ id, drawer: "unsorted", day: null }, context);
		}
	};

	const counts = (
		<span className={paper["counts"]}>
			<Count of="message">{kept.filter(({ drawer }) => drawer === "message").length}</Count>
			<Count of="note">{kept.filter(({ drawer }) => drawer === "note").length}</Count>
		</span>
	);

	if (own.kind === "unavailable") {
		return (
			<li className={styles["session"]} data-waiting="gone">
				<span className={styles["said"]}>
					{name}
					<small>{t("sessionGone")}</small>
					<ErrorLine text={taking.error} />
				</span>
				<Button
					density="compact"
					hierarchy="tertiary"
					onClick={() => void taking.run(takeOut)}
					pending={taking.pending}
				>
					{t("takeOut")}
				</Button>
			</li>
		);
	}

	return (
		<li data-waiting="">
			<a className={styles["session"]} href={links.href({ kind: "workspace", workspace: session })}>
				<span className={styles["said"]}>
					{name}
					{own.kind === "ready" ? (
						<small>{t(isAsking ? "waitsForYou" : DOING[own.held.data.activity.attention])}</small>
					) : null}
				</span>
				{counts}
				<ChevronRightIcon />
			</a>
		</li>
	);
}
