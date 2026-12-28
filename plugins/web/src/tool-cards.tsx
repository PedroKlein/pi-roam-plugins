// What the chat keeps of the agents' calls: a line for a search, and one for the pages read or not read.
import {
	agentTool,
	type FacetSelf,
	type JsonValue,
	type MessageData,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	DescriptionIcon,
	ErrorLine,
	SearchIcon,
	useHeld,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import { FoundPages, type ReadingLine, WebKind, type WhyUnread } from "../contract.ts";
import { messages } from "../messages.ts";
import { siteOf } from "./address.ts";
import { isProviderId, PROVIDER_NAMES } from "./providers.ts";
import styles from "./web.module.css";

export function webToolCards(self: FacetSelf): void {
	const words = (done: MessageData, running: MessageData) => ({
		describe: () => ({ kind: "tool", verb: done }) as const,
		running: () => ({ kind: "tool", verb: running }) as const,
	});

	toolCard(self, agentTool(WebKind.name, "search"), {
		...words(messages.message("searched", ""), messages.message("searching", "")),
		standalone: true,
		item: Searched,
	});

	toolCard(self, agentTool(WebKind.name, "read"), {
		...words(messages.message("readPages", 1), messages.message("readingPages", 1)),
		standalone: true,
		item: Read,
	});

	toolCard(self, agentTool(WebKind.name, "cite"), words(messages.message("cited"), messages.message("citing")));
}

interface CardProps {
	readonly call: ItemCall;
}

function Searched({ call }: CardProps): ReactNode {
	const { t } = useMessages(messages);
	const { query, provider, count, failed, pages } = factsOf(call);

	if (typeof query !== "string") {
		return null;
	}

	if (typeof provider !== "string" || typeof count !== "number") {
		// A call that kept nothing for its line still searched, once it is done.
		const words = { running: "searching", done: "searched" } as const;
		const key = call.status === "running" || call.status === "done" ? words[call.status] : "searchFailed";

		return <Line icon={<SearchIcon />}>{t(key, query)}</Line>;
	}

	if (provider === "") {
		return <Line icon={<WarningIcon />}>{t("searchFailed", query)}</Line>;
	}

	const before = typeof failed === "string" ? failed.split(",").filter(isProviderId) : [];

	return (
		<Line
			below={
				before.length === 0
					? t("resultsFrom", count, provider)
					: t(
							"usedInstead",
							before.map((id) => PROVIDER_NAMES[id]),
							provider,
							count,
						)
			}
			icon={<SearchIcon />}
			opened={typeof pages === "string" ? <Pages id={pages} session={call.session} /> : undefined}
		>
			{t("searched", query)}
		</Line>
	);
}

const WHY = {
	"sign-in": "whySignIn",
	blocked: "whyBlocked",
	gone: "whyGone",
	private: "whyPrivate",
	"not-text": "whyNotText",
	empty: "whyEmpty",
	"no-answer": "whyNoAnswer",
	dropped: "whyDropped",
} as const satisfies Record<WhyUnread, string>;

function Read({ call }: CardProps): ReactNode {
	const { t } = useMessages(messages);
	const facts = factsOf(call);
	const urls = listOf(facts["urls"]);

	if (call.status === "running") {
		return urls.length === 0 ? null : <Line icon={<DescriptionIcon />}>{t("readingPages", urls.length)}</Line>;
	}

	if (typeof facts["read"] !== "number") {
		return urls.length === 0 ? null : <Line icon={<DescriptionIcon />}>{t("readPages", urls.length)}</Line>;
	}

	const { read, sites, moreSites, unread, notRead, pages } = facts as unknown as ReadingLine;
	const [first] = notRead;

	return (
		<>
			{read === 0 ? null : (
				<Line
					below={t("sites", sites, moreSites)}
					icon={<DescriptionIcon />}
					opened={pages === undefined ? undefined : <Pages id={pages} session={call.session} />}
				>
					{t("readPages", read)}
				</Line>
			)}
			{first === undefined ? null : (
				<Line
					below={unread === 1 ? t(WHY[first.why]) : notRead.map(({ address }) => address).join(", ")}
					icon={<WarningIcon />}
				>
					{unread === 1 ? t("couldNotRead", first.address) : t("couldNotReadMany", unread)}
				</Line>
			)}
		</>
	);
}

function Pages({ session, id }: { readonly session: SessionId; readonly id: string }): ReactNode {
	const { t } = useMessages(messages);
	const hold = useHeld(FoundPages, { session, call: id }, ["pages"]);

	if (hold.kind !== "ready") {
		return (
			<div className={styles["found"]}>
				{hold.kind === "failed" ? <ErrorLine text={hold.error} /> : t("loading")}
			</div>
		);
	}

	const { pages } = hold.held.data;

	return pages.length === 0 ? (
		<div className={styles["found"]}>{t("notKept")}</div>
	) : (
		<ul className={styles["found"]}>
			{pages.map(({ title, url }) => (
				<li key={url}>
					<a href={url} rel="noreferrer" target="_blank">
						{title}
					</a>
					<span className={styles["quiet"]}>{siteOf(url)}</span>
				</li>
			))}
		</ul>
	);
}

/** A line of the chat about something that happened, with an icon. It opens to `opened`, if given. */
export function Line({
	icon,
	below,
	opened,
	children,
}: {
	readonly icon: ReactNode;
	readonly below?: string | undefined;
	readonly opened?: ReactNode;
	readonly children: ReactNode;
}): ReactNode {
	const [open, setOpen] = useState(false);

	const line = (
		<>
			{icon}
			<div className={styles["grow"]}>
				{children}
				{below === undefined ? null : <div className={styles["quiet"]}>{below}</div>}
			</div>
		</>
	);

	return opened === undefined ? (
		<div className={styles["moment"]} data-web-moment="">
			{line}
		</div>
	) : (
		<details
			data-web-moment=""
			onToggle={(event) => {
				setOpen(event.currentTarget.open);
			}}
		>
			<summary className={styles["moment"]}>
				{line}
				<ChevronRightIcon />
			</summary>
			{open ? opened : null}
		</details>
	);
}

/** What the call was about: what its tool kept, else its arguments while its script still runs. */
const factsOf = ({ subject, args }: ItemCall): Readonly<Record<string, JsonValue | undefined>> =>
	subject ?? (args.kind === "object" ? args.value : {});

const listOf = (value: JsonValue | undefined): readonly JsonValue[] => (Array.isArray(value) ? value : []);
