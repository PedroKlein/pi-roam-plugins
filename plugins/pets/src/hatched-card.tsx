// The card in a chat with the pet an agent drew. Each new look of a pet has the card, in place of the one before.
import { IconButton } from "@earendil-works/elanor-react";
import { ChevronLeftIcon, ChevronRightIcon, ErrorLine, useHeld } from "@earendil-works/pi-roam/v1/web";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import { Look } from "../contract.ts";
import styles from "./pets-page.module.css";
import { Preview } from "./preview.tsx";
import { useWords } from "./words.ts";

const LOOKS = ["looks"] as const;

export function HatchedCard({ call }: { readonly call: ItemCall }): ReactNode {
	const t = useWords();
	const id = call.subject?.["id"];
	const hold = useHeld(Look, typeof id === "string" ? { id } : undefined, LOOKS);
	const [back, setBack] = useState(0);

	if (hold.kind !== "ready") {
		return null;
	}

	const { looks } = hold.held.data;
	const newest = looks.length - 1;
	const at = Math.max(0, newest - back);
	const shown = looks[at];

	if (shown === undefined) {
		return (
			<div className={styles["card"]}>
				<ErrorLine text={t("flewAway")} />
			</div>
		);
	}

	if (looks[newest]?.id !== id) {
		return null;
	}

	return (
		<div className={styles["card"]}>
			<Preview pet={shown.pet}>
				{newest === 0 ? null : (
					<div className={styles["looksOf"]}>
						<IconButton
							aria-label={t("earlierLook")}
							disabled={at === 0}
							hierarchy="tertiary"
							onClick={() => {
								setBack(newest - at + 1);
							}}
						>
							<ChevronLeftIcon />
						</IconButton>
						<output>{t("lookOf", at + 1, looks.length)}</output>
						<IconButton
							aria-label={t("laterLook")}
							disabled={at === newest}
							hierarchy="tertiary"
							onClick={() => {
								setBack(newest - at - 1);
							}}
						>
							<ChevronRightIcon />
						</IconButton>
					</div>
				)}
			</Preview>
		</div>
	);
}
