// The way to the Desk: a row under Search in the coding app's sidebar, with what is being done now, and a command.
import { ButtonLink } from "@earendil-works/elanor-react";
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, pageHold, TaskAltIcon, useCommand, useMessages } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { modalRouteView, openModalRoute, useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import styles from "./desk.module.css";
import { useDesk } from "./desk-here.ts";
import { DeskModalRoute, DeskPage } from "./desk-page.tsx";
import { FocusRow } from "./focus.tsx";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";

const OpenDesk: Command = {
	id: adhdPlugin.id("open-desk"),
	title: messages.message("openDesk"),
	icon: TaskAltIcon,
};

/** Puts the Desk on the page, with its row and its command, and the row of Focus. */
export function deskOverPage(self: FacetSelf): void {
	modalRouteView(self, { id: DeskModalRoute, component: DeskPage });

	self.contribute(CodingRailSections, [
		{ slot: "header", part: adhdPlugin.id("desk"), order: 3, component: DeskRow },
		{ slot: "header", part: adhdPlugin.id("focus"), order: 4, component: FocusRow },
	]);

	command(self, OpenDesk);
	pageHold(self, DeskCommand);
}

function DeskCommand(): null {
	useCommand(OpenDesk, () => {
		openModalRoute(DeskModalRoute);
	});

	return null;
}

function DeskRow(): ReactNode {
	const { t } = useMessages(messages);
	const href = useModalRouteHref();
	const desk = useDesk();

	if (desk === undefined) {
		return null;
	}

	const { unsorted, next, now } = desk;
	const count = unsorted.length + next.length + (now === undefined ? 0 : 1);
	const step = now?.steps.find(({ done }) => !done);

	return (
		<>
			<ButtonLink
				className={styles["rail"]}
				data-desk-row=""
				hierarchy="tertiary"
				href={href(DeskModalRoute)}
				iconStart={<TaskAltIcon />}
			>
				<span>{t("desk")}</span>
				{count === 0 ? null : <span className={styles["railCount"]}>{count}</span>}
			</ButtonLink>
			{now === undefined ? null : (
				<a
					className={`${paper["paper"] ?? ""} ${styles["railNow"] ?? ""}`}
					data-rail-now=""
					href={href(DeskModalRoute)}
				>
					<b>{t("now")}</b>
					<span>{step?.text ?? textOf(now.parts)}</span>
				</a>
			)}
		</>
	);
}
