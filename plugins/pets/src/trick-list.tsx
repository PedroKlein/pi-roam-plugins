// The tricks a pet learned: to look at, give another name, or forget.
import { Button } from "@earendil-works/elanor-react";
import { type ReactNode, useState } from "react";
import { Text } from "./personality.tsx";
import { isSame, type Trick } from "./pet.ts";
import styles from "./pets-page.module.css";
import { useWords } from "./words.ts";

export function Tricks(props: {
	readonly tricks: readonly Trick[];
	readonly onTry: (trick: Trick) => void;
	readonly onChange: (tricks: Trick[]) => void;
}): ReactNode {
	const { tricks, onTry, onChange } = props;
	const t = useWords();
	const [renamed, setRenamed] = useState<string>();
	const [taken, setTaken] = useState<string>();

	const rename = (trick: Trick, name: string) => {
		const isTaken = tricks.some((one) => one !== trick && isSame(one.name, name));
		setTaken(isTaken ? name : undefined);

		if (!isTaken && name !== "") {
			setRenamed(undefined);
			onChange(tricks.map((one) => (one === trick ? { ...one, name } : one)));
		}
	};

	return tricks.length === 0 ? null : (
		<section>
			<h3>{t("tricks")}</h3>
			<ul className={styles["tricks"]}>
				{tricks.map((trick) => {
					const { name } = trick;

					return (
						<li data-trick-row={name} key={name}>
							{renamed === name ? (
								<Text
									label={t("renameOne", name)}
									max={30}
									onSave={(text) => {
										rename(trick, text);
									}}
									value={name}
								/>
							) : (
								<span className={styles["grow"]}>{name}</span>
							)}
							<Button
								aria-label={t("tryOne", name)}
								density="compact"
								hierarchy="tertiary"
								onClick={() => {
									onTry(trick);
								}}
							>
								{t("tryIt")}
							</Button>
							<Button
								aria-expanded={renamed === name}
								aria-label={t("renameOne", name)}
								density="compact"
								hierarchy="tertiary"
								onClick={() => {
									setTaken(undefined);
									setRenamed(renamed === name ? undefined : name);
								}}
							>
								{t("rename")}
							</Button>
							<Button
								aria-label={t("forgetOne", name)}
								density="compact"
								hierarchy="tertiary"
								onClick={() => {
									onChange(tricks.filter((one) => one !== trick));
								}}
							>
								{t("forgetIt")}
							</Button>
						</li>
					);
				})}
			</ul>
			{taken === undefined ? null : <small role="alert">{t("nameTaken", taken)}</small>}
		</section>
	);
}
