// Which computer a sandbox runs on, in its form.
import { Button } from "@earendil-works/elanor-react";
import { idOf, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CheckIcon,
	ExpandMoreIcon,
	Menu,
	useLinks,
	useMessages,
	usePopup,
	useThing,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import type { JSX, ReactNode } from "react";
import { type RunnerNow, Runners } from "../contract.ts";
import { messages } from "../messages.ts";
import { whenText } from "./runners-page.tsx";
import styles from "./sandboxes.module.css";

const READ = ["runners"] as const;
const KIND = { kind: Runners } as const;

/** The Runners thing, for those who may open it. */
function useRunners() {
	const list = useThings(PI_WORKSPACE, KIND);
	const row = list.kind === "ready" ? list.rows[0] : undefined;
	const thing = row === undefined ? undefined : idOf(Runners, row);
	const hold = useThing(Runners, PI_WORKSPACE, thing, READ);

	return { thing, runners: hold.kind === "ready" ? hold.held.data.runners : [] };
}

export function RunsOn({
	value,
	known,
	onChange,
}: {
	readonly value: string;
	/** What the sandbox itself says; a new one says nothing yet. */
	readonly known: readonly RunnerNow[] | undefined;
	readonly onChange: ((runner: string) => void) | undefined;
}): ReactNode {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const links = useLinks();
	const { thing, runners } = useRunners();

	const item = (name: string, line: string): JSX.Element => (
		<Menu.Item
			key={name}
			data-runs-on={name}
			icon={name === value ? <CheckIcon /> : <span />}
			onClick={() => {
				onChange?.(name);
			}}
		>
			<span className={styles["runner"]}>
				{name === "" ? t("thisDevice") : name}
				<span className={styles["quiet"]}>{line}</span>
			</span>
		</Menu.Item>
	);

	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<Button
						className={styles["runsOn"]}
						data-pick-runner=""
						disabled={onChange === undefined}
						hierarchy="secondary"
						iconEnd={<ExpandMoreIcon />}
					>
						{value === "" ? t("runsOnDocker") : value}
					</Button>
				}
			/>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup>
						{item("", t("withDocker"))}
						{(known ?? runners).map(({ name, docker, isConnected, seenAt }) =>
							item(name, isConnected ? t("connectedWith", docker) : t("awaySince", whenText(seenAt))),
						)}
						{thing === undefined ? null : (
							<>
								<Menu.Separator />
								<Menu.Item
									icon={<AddIcon />}
									onClick={() => {
										links.open({ kind: "thing", workspace: PI_WORKSPACE, thing }, { kind: "settings" });
									}}
								>
									<span className={styles["runner"]}>
										{t("addComputerItem")}
										<span className={styles["quiet"]}>{t("opensRunners")}</span>
									</span>
								</Menu.Item>
							</>
						)}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
