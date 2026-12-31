// The way to the page: a row under New in the coding app's sidebar.
import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useLinks, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { useDesk } from "./desk-here.ts";
import { SendIcon } from "./icons.tsx";
import styles from "./page.module.css";

const NOTHING = [] as const;

export function RailRow(): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const desk = useDesk();
	const pi = useWorkspace(PI_WORKSPACE, NOTHING);
	const opening = useAction();

	// Whoever can't make a place in this Pi can't have one of their own to send work from.
	if (desk === undefined || pi.kind !== "ready" || pi.held.can.make === undefined) {
		return null;
	}

	const open = async () => {
		const home = await opening.run(async (context) => desk.act.home({}, context));

		if (home.kind === "done") {
			links.open({ kind: "workspace", workspace: home.value });
		}
	};

	return (
		<>
			<Button
				className={styles["rail"]}
				data-send-work-row=""
				hierarchy="tertiary"
				iconStart={<SendIcon />}
				onClick={() => void open()}
			>
				{t("sendWork")}
			</Button>
			<ErrorLine text={opening.error} />
		</>
	);
}
