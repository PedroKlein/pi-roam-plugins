// The small chat above a pet: a person tells it something, and it answers or does it.
import { ButtonLink, Input } from "@earendil-works/elanor-react";
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useLinks } from "@earendil-works/pi-roam/v1/web";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Pet } from "./pet.ts";
import styles from "./pets.module.css";
import { PetsModalRoute } from "./pets-route.ts";
import { useWords } from "./words.ts";

const LISTED = 3;
const HINTS = ["hintClimb", "hintCorner", "hintTrick", "hintTalk"] as const;

export function ChatNote(props: {
	readonly pet: Pet;
	/** What it says now. */
	readonly line: string | undefined;
	/** What was written to it and not sent. */
	readonly text: string;
	readonly onText: (text: string) => void;
	readonly isThinking: boolean;
	readonly isAsleep: boolean;
	readonly working: readonly SelectionRow[];
	/** How often it was poked: each time the words go to it again. */
	readonly pokes: number;
	readonly onTell: (text: string) => void;
	readonly onClose: () => void;
}): ReactNode {
	const { pet, line, text, onText, isThinking, isAsleep, working, pokes, onTell, onClose } = props;
	const t = useWords();
	const links = useLinks();
	const href = useModalRouteHref();
	const [hint] = useState(() => HINTS[Math.floor(Math.random() * HINTS.length)] ?? "hintClimb");
	const input = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (pokes > 0) {
			input.current?.focus({ preventScroll: true });
		}
	}, [pokes]);

	return (
		<form
			className={styles["note"]}
			data-pet-note=""
			onSubmit={(event) => {
				event.preventDefault();

				if (text.trim() !== "") {
					onTell(text.trim());
					onText("");
				}
			}}
		>
			<p data-pet-says="">{isThinking ? <span className={styles["thinks"]}>{t("thinking")}</span> : line}</p>
			<Input
				aria-label={t("tell", pet.name)}
				autoComplete="off"
				maxLength={500}
				onChange={(event) => {
					onText(event.currentTarget.value);
				}}
				placeholder={t(hint)}
				ref={input}
				value={text}
			/>
			<div className={styles["acts"]}>
				<small className={`${styles["grow"] ?? ""} ${styles["busy"] ?? ""}`}>
					{isAsleep ? t("asleep") : null}
					{!isAsleep && working.length > 0 ? t("working", working.length) : null}
					{working.slice(0, LISTED).map(({ row, name }) => (
						<a
							href={links.href({ kind: "workspace", workspace: row as WorkspaceId })}
							key={row}
							onClick={onClose}
						>
							{name}
						</a>
					))}
				</small>
				<ButtonLink density="compact" hierarchy="tertiary" href={href(PetsModalRoute)} onClick={onClose}>
					{t("pets")}
				</ButtonLink>
			</div>
		</form>
	);
}
