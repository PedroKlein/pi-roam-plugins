// The card in a chat with the pet an agent drew.
import { ErrorLine, useHeld } from "@earendil-works/pi-roam/v1/web";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { Look } from "../contract.ts";
import styles from "./pets-page.module.css";
import { Preview } from "./preview.tsx";
import { useWords } from "./words.ts";

const PET = ["pet"] as const;

export function HatchedCard({ call }: { readonly call: ItemCall }): ReactNode {
	const t = useWords();
	const id = call.subject?.["id"];
	const hold = useHeld(Look, typeof id === "string" ? { id } : undefined, PET);

	if (hold.kind !== "ready") {
		return null;
	}

	const { pet } = hold.held.data;

	return (
		<div className={styles["card"]}>{pet === null ? <ErrorLine text={t("flewAway")} /> : <Preview pet={pet} />}</div>
	);
}
