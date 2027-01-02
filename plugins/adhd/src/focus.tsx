// Focus on one thing: the row and command that start it, its pages, and what goes on over every page meanwhile.
import { Button } from "@earendil-works/elanor-react";
import { type FacetSelf, sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Command, command, pageHold, useCommand, useMessages } from "@earendil-works/pi-roam/v1/web";
import { CodingRailActions } from "@earendil-works/pi-roam/v1/web/coding";
import { modalRouteView, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useLayoutEffect } from "react";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import { BeginPage } from "./begin.tsx";
import desk from "./desk.module.css";
import styles from "./focus.module.css";
import { useFocus, useForgetReached, useParking } from "./focus-here.ts";
import { BeginRoute, BreakRoute, openBegin, openPickUp, ParkedRoute, PickUpRoute, RestRoute } from "./focus-routes.ts";
import { FocusOver } from "./focus-side.tsx";
import { TargetIcon } from "./icons.tsx";
import { ParkedPage } from "./parked.tsx";
import { PickUpPage } from "./pick-up.tsx";
import { Bell, BreakPage } from "./pomodoro.tsx";
import { RestPage } from "./rest.tsx";
import { KeepNotes } from "./standings.ts";

const OpenFocus: Command = { id: adhdPlugin.id("focus"), title: messages.message("focus"), icon: TargetIcon };

/** Puts Focus on the page, but for its row, `FocusRow`. */
export function focusOverPage(self: FacetSelf): void {
	modalRouteView(self, { id: BeginRoute, component: BeginPage });
	modalRouteView(self, { id: RestRoute, component: RestPage });
	modalRouteView(self, { id: BreakRoute, component: BreakPage });
	modalRouteView(self, { id: ParkedRoute, component: ParkedPage });
	modalRouteView(self, { id: PickUpRoute, component: PickUpPage });
	command(self, OpenFocus);
	pageHold(self, FocusHold);

	self.contribute(CodingRailActions, [
		{
			id: adhdPlugin.id("focus-on-this"),
			title: messages.message("focusOnThis"),
			order: 75,
			icon: TargetIcon,
			appliesTo: (row) => row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name,
			run: async ({ workspace, name }) => {
				openBegin({ session: sessionOf(workspace), goal: name });

				return Promise.resolve();
			},
		},
	]);
}

function FocusHold(): ReactNode {
	const { t } = useMessages(messages);
	const [here] = useFocus();
	const hasParked = (useParking()?.parked.length ?? 0) > 0;
	const isOn = here !== undefined;
	useForgetReached();

	useCommand(OpenFocus, () => {
		if (isOn) {
			openModalRoute(ParkedRoute);
		} else {
			openBegin();
		}
	});

	useLayoutEffect(() => {
		const { classList, style } = document.documentElement;
		const name = styles["on"] ?? "";

		if (!isOn) {
			return undefined;
		}

		classList.add(name);
		style.setProperty("--adhd-write-next", JSON.stringify(t("writeNext")));

		return () => {
			classList.remove(name);
			style.removeProperty("--adhd-write-next");
		};
	}, [isOn, t]);

	return (
		<>
			{hasParked ? <KeepNotes /> : null}
			<Bell />
		</>
	);
}

/** The row under the Desk's that starts a focus, with what is parked still after one. */
export function FocusRow(): ReactNode {
	const { t } = useMessages(messages);
	const [here] = useFocus();
	const count = useParking()?.parked.length ?? 0;

	return (
		<>
			<Button
				className={desk["rail"]}
				data-focus-row=""
				hierarchy="tertiary"
				iconStart={<TargetIcon />}
				onClick={() => {
					openBegin();
				}}
			>
				{t("focus")}
			</Button>
			{here !== undefined || count === 0 ? null : (
				<button
					className={styles["left"]}
					data-still-parked=""
					onClick={() => {
						openPickUp();
					}}
					type="button"
				>
					{t("sessionsParked", count)}
				</button>
			)}
			<FocusOver />
		</>
	);
}
