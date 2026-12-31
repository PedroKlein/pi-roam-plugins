// The way to the page: a row under New in the coding app's sidebar.
import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useLinks, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ReactNode } from "react";
import { OpensWith } from "../contract.ts";
import { messages } from "../messages.ts";
import { useDesk } from "./desk-here.ts";
import { SendIcon } from "./icons.tsx";
import { useMac } from "./mac-here.ts";
import styles from "./page.module.css";
import { keysOf } from "./words.ts";

const NOTHING = [] as const;

export function RailRow(): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const desk = useDesk();
	const pi = useWorkspace(PI_WORKSPACE, NOTHING);
	const opening = useAction();
	const mac = useMac();
	const [shortcut] = usePreference(OpensWith);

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
				<span>{t("sendWork")}</span>
				{mac?.now.box === "ready" && shortcut !== null ? (
					<span className={styles["railKeys"]}>{keysOf(shortcut)}</span>
				) : null}
			</Button>
			<ErrorLine text={opening.error} />
		</>
	);
}
