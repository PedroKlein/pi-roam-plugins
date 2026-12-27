// The Sources pane: the pages behind the answers with their exact passages, what else was read and found, and what a
// person adds, drops or asks to have read.
import { Button, ButtonLink, Input, Text } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	OpenInNewIcon,
	type PlainAccess,
	PublicIcon,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, type SubmitEvent, useEffect, useId, useState } from "react";
import { type Source, Sources } from "../contract.ts";
import { messages } from "../messages.ts";
import { siteOf } from "./address.ts";
import { showNumber } from "./citations.tsx";
import { useHasBrowser, useOpenPage } from "./open-page.ts";
import styles from "./web.module.css";

type Change = PlainAccess<typeof Sources>;

interface Place {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}

export function SourcesPane({ session, conversation, route }: SidePartProps<number | undefined>): ReactNode {
	const { t } = useMessages(messages);
	const hold = useHeld(Sources, { session }, ["sources", "canChange"]);
	const number = route.value;

	useEffect(() => {
		showNumber(session, number);

		return () => {
			showNumber(session, undefined);
		};
	}, [session, number]);

	if (hold.kind !== "ready") {
		return (
			<div className={styles["pane"]}>
				{hold.kind === "failed" ? <ErrorLine text={hold.error} /> : <Text>{t("loading")}</Text>}
			</div>
		);
	}

	const { data, plain } = hold.held;

	return (
		<div className={styles["pane"]} data-web-sources="">
			{data.canChange ? <AddSource change={plain} /> : null}
			{data.sources.length === 0 ? <Text className={styles["quiet"]}>{t("noSources")}</Text> : null}
			<Groups
				change={data.canChange ? plain : undefined}
				conversation={conversation}
				number={number}
				onNumber={route.replace}
				session={session}
				sources={data.sources}
			/>
		</div>
	);
}

function AddSource({ change }: { readonly change: Change }): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction();
	const [text, setText] = useState("");

	const add = async (event: SubmitEvent): Promise<void> => {
		event.preventDefault();

		if (text.trim() !== "" && (await action.run(async (ctx) => change.add({ text }, ctx))).kind === "done") {
			setText("");
		}
	};

	return (
		<form className={styles["addForm"]} onSubmit={(event) => void add(event)}>
			<Input aria-label={t("addLabel")} onValueChange={setText} placeholder={t("addLabel")} value={text} />
			<Button hierarchy="secondary" pending={action.pending} type="submit">
				{t("add")}
			</Button>
			<ErrorLine text={action.error} />
		</form>
	);
}

interface GroupsProps extends Place {
	readonly sources: readonly Source[];
	/** None: only shown. */
	readonly change: Change | undefined;
	/** The number of the source shown open. */
	readonly number: number | undefined;
	readonly onNumber: (number: number | undefined) => void;
}

function Groups({ sources, number, onNumber, ...shared }: GroupsProps): ReactNode {
	const { t } = useMessages(messages);
	/** The open source that has no number. */
	const [other, setOther] = useState<string>();
	const [more, setMore] = useState(false);

	const live = sources.filter(({ dropped }) => !dropped);
	const added = live.filter(({ asked }) => asked === "added");
	const rest = live.filter(({ asked }) => asked !== "added");
	const cited = rest.filter((source) => source.number !== undefined).sort(byNumber);
	const read = rest.filter((source) => source.number === undefined && source.readAt !== undefined);
	const found = rest.filter((source) => source.number === undefined && source.readAt === undefined);

	const group = (name: string, rows: readonly Source[], fold?: ReactNode, folded = false): ReactNode =>
		rows.length === 0 ? null : (
			<section data-web-group={name}>
				<div className={styles["head"]}>
					<h2>
						{name} <span className={styles["count"]}>{rows.length}</span>
					</h2>
					{fold}
				</div>
				<ul className={styles["list"]}>
					{(folded ? [] : rows).map((source) => (
						<SourceRow
							{...shared}
							key={source.id}
							onToggle={() => {
								const isOpen = source.number === undefined ? other === source.id : number === source.number;
								setOther(isOpen || source.number !== undefined ? undefined : source.id);
								onNumber(isOpen ? undefined : source.number);
							}}
							open={
								source.number === undefined
									? number === undefined && other === source.id
									: number === source.number
							}
							source={source}
						/>
					))}
				</ul>
			</section>
		);

	return (
		<>
			{group(t("youAdded"), added)}
			{group(t("inAnswer"), cited)}
			{group(t("notUsed"), read)}
			{group(
				t("droppedByYou"),
				sources.filter(({ dropped }) => dropped),
			)}
			{group(
				t("notRead"),
				found,
				<Button
					aria-expanded={more}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setMore(!more);
					}}
				>
					{t(more ? "hide" : "show")}
				</Button>,
				!more,
			)}
		</>
	);
}

const byNumber = (a: Source, b: Source): number => (a.number ?? 0) - (b.number ?? 0);

function SourceRow({
	source,
	open,
	onToggle,
	change,
	...place
}: Place & {
	readonly source: Source;
	readonly open: boolean;
	readonly onToggle: () => void;
	readonly change: Change | undefined;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction();
	const details = useId();
	const { id, title, url, number, asked } = source;
	const act = actOn(source);

	const words = (
		<>
			{number === undefined ? null : (
				<span className={styles["number"]} data-on={open ? "" : undefined}>
					{number}
				</span>
			)}
			<span className={styles["grow"]}>
				<span className={styles["line"]}>{title}</span>
				<span className={`${styles["line"] ?? ""} ${styles["quiet"] ?? ""}`}>
					{asked === "added" ? t("nextMessage") : whereFrom(source, (day) => t("sourceDate", day))}
				</span>
			</span>
		</>
	);

	return (
		<li data-web-source={id}>
			<div className={styles["row"]}>
				{url === "" ? (
					<span className={styles["press"]}>{words}</span>
				) : (
					<button
						aria-controls={open ? details : undefined}
						aria-expanded={open}
						className={styles["press"]}
						onClick={onToggle}
						type="button"
					>
						{words}
					</button>
				)}
				{change === undefined ? null : (
					<Button
						aria-label={t("actOn", t(act), title)}
						density="compact"
						disabled={act === "asked"}
						hierarchy="tertiary"
						onClick={() => void action.run(async (ctx) => perform(change, act, id, ctx))}
						pending={action.pending}
					>
						{t(act)}
					</Button>
				)}
			</div>
			<ErrorLine text={action.error} />
			{open ? (
				<div className={styles["passages"]} id={details}>
					<PageLinks {...place} url={url} />
					<Passages source={source} />
				</div>
			) : null}
		</li>
	);
}

type Act = "remove" | "useAgain" | "drop" | "asked" | "readIt";

function actOn({ asked, dropped, readAt, number }: Source): Act {
	if (dropped) {
		return "useAgain";
	}

	if (asked !== undefined) {
		return asked === "added" ? "remove" : "asked";
	}

	return readAt === undefined && number === undefined ? "readIt" : "drop";
}

async function perform(change: Change, act: Act, id: string, ctx: Parameters<Change["drop"]>[1]): Promise<unknown> {
	switch (act) {
		case "remove":
			return change.remove({ id }, ctx);
		case "readIt":
			return change.want({ id }, ctx);
		case "drop":
		case "useAgain":
			return change.drop({ id, dropped: act === "drop" }, ctx);
		case "asked":
			return undefined;
	}
}

const whereFrom = ({ url, date }: Source, day: (date: string) => string): string =>
	date === undefined ? siteOf(url) : `${siteOf(url)}, ${day(date)}`;

function Passages({ source: { quotes, opening, readAt } }: { readonly source: Source }): ReactNode {
	const { t } = useMessages(messages);

	const start = opening === undefined || opening === "" ? [] : [{ text: opening, under: "" }];
	const shown = quotes.length > 0 ? quotes : start;

	return shown.map(({ text, under }) => (
		<div className={styles["passage"]} key={text}>
			<blockquote>{quotes.length > 0 ? t("quoted", text) : text}</blockquote>
			{readAt === undefined ? null : (
				<div className={styles["quiet"]}>
					{under === "" ? t("readAtAlone", readAt) : `${t("under", under)}, ${t("readAt", readAt)}`}
				</div>
			)}
		</div>
	));
}

function PageLinks({ url, ...place }: Place & { readonly url: string }): ReactNode {
	const { t } = useMessages(messages);
	const hasBrowser = useHasBrowser();

	return (
		<div className={styles["links"]}>
			<ButtonLink hierarchy="secondary" href={url} iconStart={<OpenInNewIcon />} rel="noreferrer" target="_blank">
				{t("openPage")}
			</ButtonLink>
			{hasBrowser ? <ShowInBrowser {...place} url={url} /> : null}
		</div>
	);
}

function ShowInBrowser({ session, conversation, url }: Place & { readonly url: string }): ReactNode {
	const { t } = useMessages(messages);
	const { ready, pending, error, open } = useOpenPage(session, conversation);

	return (
		<>
			<Button
				disabled={!ready}
				hierarchy="secondary"
				iconStart={<PublicIcon />}
				onClick={() => void open(url)}
				pending={pending}
			>
				{t("showInBrowser")}
			</Button>
			<ErrorLine text={error} />
		</>
	);
}
