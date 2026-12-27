// What the chat keeps of the agents' calls: a line for a search, and one for the pages read or not read.
import { agentTool, type FacetSelf, type JsonValue, type MessageData } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	DescriptionIcon,
	SearchIcon,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { WebKind, type WhyUnread } from "../contract.ts";
import { messages } from "../messages.ts";
import { shortAddress, siteOf } from "./address.ts";
import { isProviderId, PROVIDER_NAMES } from "./providers.ts";
import styles from "./web.module.css";

const SITES_NAMED = 2;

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
	const { query, provider, count, failed, results } = factsOf(call);

	if (typeof query !== "string") {
		return null;
	}

	if (typeof provider !== "string" || typeof count !== "number") {
		return <Line icon={<SearchIcon />}>{t(call.status === "running" ? "searching" : "searchFailed", query)}</Line>;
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
			pages={listOf(results).map((result) => result as unknown as Page)}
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
	const urls = listOf(facts["urls"]).filter((url) => typeof url === "string");
	const unread = listOf(facts["unread"]).map((page) => page as { readonly url: string; readonly why: WhyUnread });

	if (urls.length === 0) {
		return null;
	}

	if (call.status === "running") {
		return <Line icon={<DescriptionIcon />}>{t("readingPages", urls.length)}</Line>;
	}

	const read = urls.filter((url) => !unread.some((page) => page.url === url));
	const sites = [...new Set(read.map(siteOf))];
	const [first] = unread;

	return (
		<>
			{read.length === 0 ? null : (
				<Line
					below={t("sites", sites.slice(0, SITES_NAMED), Math.max(0, sites.length - SITES_NAMED))}
					icon={<DescriptionIcon />}
					pages={read.map((url) => ({ title: shortAddress(url), url }))}
				>
					{t("readPages", read.length)}
				</Line>
			)}
			{first === undefined ? null : (
				<Line
					below={unread.length === 1 ? t(WHY[first.why]) : unread.map(({ url }) => shortAddress(url)).join(", ")}
					icon={<WarningIcon />}
				>
					{unread.length === 1 ? t("couldNotRead", shortAddress(first.url)) : t("couldNotReadMany", unread.length)}
				</Line>
			)}
		</>
	);
}

interface Page {
	readonly title: string;
	readonly url: string;
}

/** A line of the chat about something that happened, with an icon. It opens to its `pages`, if it has any. */
export function Line({
	icon,
	below,
	pages = [],
	children,
}: {
	readonly icon: ReactNode;
	readonly below?: string | undefined;
	readonly pages?: readonly Page[];
	readonly children: ReactNode;
}): ReactNode {
	const line = (
		<>
			{icon}
			<div className={styles["grow"]}>
				{children}
				{below === undefined ? null : <div className={styles["quiet"]}>{below}</div>}
			</div>
		</>
	);

	return pages.length === 0 ? (
		<div className={styles["moment"]} data-web-moment="">
			{line}
		</div>
	) : (
		<details data-web-moment="">
			<summary className={styles["moment"]}>
				{line}
				<ChevronRightIcon />
			</summary>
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
		</details>
	);
}

/** What the call was about: what its tool kept, else its arguments while its script still runs. */
const factsOf = ({ subject, args }: ItemCall): Readonly<Record<string, JsonValue | undefined>> =>
	subject ?? (args.kind === "object" ? args.value : {});

const listOf = (value: JsonValue | undefined): readonly JsonValue[] => (Array.isArray(value) ? value : []);
