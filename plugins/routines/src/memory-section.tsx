// What a routine's runs remember: the switch, and the note as people and runs left it.
import { Button, Switch, TextArea } from "@earendil-works/elanor-react";
import type { IdOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { Rules } from "../contract.ts";
import type { HeldRules } from "./routine-page.tsx";
import styles from "./routines.module.css";
import { Section } from "./section.tsx";
import { useWords } from "./words.ts";

const NOTES = ["notes"] as const;

export function MemorySection({
	workspace,
	rules,
	held,
}: {
	readonly workspace: WorkspaceId;
	readonly rules: IdOf<typeof Rules> | undefined;
	readonly held: HeldRules;
}): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const [typed, setTyped] = useState<string>();
	const { setup } = held.data;
	const kept = useThing(Rules, workspace, rules, NOTES);
	const notes = kept.kind === "ready" ? kept.held.data.notes : "";
	const { edit } = held.can;

	return (
		<Section
			actions={
				<Switch.Root
					aria-label={t("memory")}
					checked={setup.memory}
					data-routine-memory=""
					disabled={edit === undefined}
					onCheckedChange={(memory) =>
						void action.run(async (context) => edit?.setSetup({ ...setup, memory }, context))
					}
				>
					<Switch.Thumb />
				</Switch.Root>
			}
			title={t("memory")}
		>
			{setup.memory ? null : <p className={styles["quiet"]}>{t("memoryNote")}</p>}
			{setup.memory && typed === undefined ? (
				<div className={styles["note"]}>
					<p className={styles["prompt"]}>{notes === "" ? t("noNotes") : notes}</p>
					{edit === undefined || kept.kind !== "ready" ? null : (
						<Button
							hierarchy="tertiary"
							onClick={() => {
								setTyped(notes);
							}}
						>
							{t("edit")}
						</Button>
					)}
				</div>
			) : null}
			{setup.memory && typed !== undefined ? (
				<div className={styles["form"]}>
					<TextArea aria-label={t("memory")} maxLength={4000} onValueChange={setTyped} rows={5} value={typed} />
					<div className={styles["actions"]}>
						<Button
							onClick={() =>
								void action
									.run(async (context) => edit?.remember({ notes: typed }, context))
									.then(({ kind }) => {
										if (kind === "done") {
											setTyped(undefined);
										}
									})
							}
							pending={action.pending}
						>
							{t("save")}
						</Button>
						<Button
							hierarchy="tertiary"
							onClick={() => {
								setTyped(undefined);
							}}
						>
							{t("cancel")}
						</Button>
					</div>
				</div>
			) : null}
			<ErrorLine text={action.error} />
		</Section>
	);
}
