// The terminals beside the chat.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { ErrorLine } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { useAppsHere } from "./apps-here.ts";
import { useIsWindowOpen } from "./beside.ts";
import { RunningFor, TerminalFooter } from "./footer.tsx";
import { WindowIcon } from "./icons.tsx";
import { RoamPane } from "./roam-pane.tsx";
import { WindowRoute } from "./routes.ts";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import { TerminalTabs } from "./tabs.tsx";
import styles from "./terminal.module.css";
import { useOpen } from "./use-open.ts";
import { useWords } from "./words.ts";

export function SidePane({ session, route }: SidePartProps<TerminalId | undefined>): ReactNode {
	const here = useSessionHere(session);

	return here === undefined ? null : (
		<Shown here={here} onShow={route.replace} session={session} shown={route.value} />
	);
}

interface ShownProps {
	readonly here: SessionHere;
	readonly session: SessionId;
	readonly shown: TerminalId | undefined;
	readonly onShow: (terminal: TerminalId | undefined) => void;
}

function Shown({ here, session, shown, onShow }: ShownProps): ReactNode {
	const t = useWords();
	const { open, action } = useOpen(here);
	const places = useAppsHere(session) ?? [];
	const isElsewhere = useIsWindowOpen();
	const { rows } = here;

	const row =
		rows.find(({ terminal }) => terminal === shown) ??
		rows.findLast(({ run }) => run.kind === "running") ??
		rows.at(-1);

	const app = row && places.flatMap(({ apps }) => apps).find(({ name }) => name === row.name);

	return (
		<section className={styles["whole"]} data-main-foot="" data-terminal-side="">
			<header className={styles["head"]}>
				<TerminalTabs
					here={here}
					onClosed={() => {
						onShow(undefined);
					}}
					onShow={onShow}
					shown={row?.terminal}
				/>
				<span className={styles["space"]} />
				{row === undefined ? null : (
					<Button
						data-terminal-window-open=""
						density="compact"
						hierarchy="tertiary"
						iconStart={<WindowIcon />}
						onClick={() => {
							openModalRoute(WindowRoute, [session, row.terminal]);
						}}
					>
						{t("openAsWindow")}
					</Button>
				)}
			</header>
			<ErrorLine text={action.error} />
			{row === undefined ? (
				<p className={styles["none"]}>{t("noneOpen")}</p>
			) : (
				<>
					{isElsewhere ? <div className={styles["screen"]} /> : <RoamPane here={here} terminal={row.terminal} />}
					<TerminalFooter
						here={here}
						onAgain={app === undefined ? undefined : () => void open(app, "beside", row.location)}
						row={row}
					>
						<RunningFor row={row} />
					</TerminalFooter>
				</>
			)}
		</section>
	);
}
