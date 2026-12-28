// What a routine does, as a person writes it: a prompt for an agent, or a command that needs no model.
import { Tabs, TextArea } from "@earendil-works/elanor-react";
import { RowList } from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import type { ReactNode } from "react";
import type { Draft } from "../contract.ts";
import { Labelled } from "./labelled.tsx";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

interface WorkProps {
	readonly draft: Draft;
	readonly onChange: (draft: Draft) => void;
}

export function WorkField({ draft, onChange }: WorkProps): ReactNode {
	const t = useWords();
	const { command, ...agent } = draft;

	return (
		<div className={styles["fields"]} data-routine-work={command === undefined ? "agent" : "command"}>
			<Tabs.Root
				onValueChange={(next: string) => {
					onChange(next === "command" ? { ...draft, command: command ?? "" } : agent);
				}}
				value={command === undefined ? "agent" : "command"}
			>
				<Tabs.List aria-label={t("does")}>
					<Tabs.Tab value="agent">{t("anAgent")}</Tabs.Tab>
					<Tabs.Tab value="command">{t("aCommand")}</Tabs.Tab>
					<Tabs.Indicator />
				</Tabs.List>
			</Tabs.Root>
			{command === undefined ? (
				<>
					<Labelled hint={t("promptHint")} label={t("prompt")}>
						{(id) => (
							<TextArea
								id={id}
								onValueChange={(prompt) => {
									onChange({ ...draft, prompt });
								}}
								rows={5}
								value={draft.prompt}
							/>
						)}
					</Labelled>
					<ModelField draft={draft} onChange={onChange} />
				</>
			) : (
				<Labelled hint={t("commandHint")} label={t("commandLabel")}>
					{(id) => (
						<TextArea
							id={id}
							monospace
							onValueChange={(next) => {
								onChange({ ...draft, command: next });
							}}
							rows={3}
							value={command}
						/>
					)}
				</Labelled>
			)}
		</div>
	);
}

function ModelField({ draft, onChange }: WorkProps): ReactNode {
	const t = useWords();
	const offered = useSessionModels(draft.place, "new");
	const { model, ...rest } = draft;

	return (
		<div className={styles["starts"]}>
			<RowList>
				<ModelPicker
					models={offered.kind === "ready" ? offered.rows : undefined}
					onChange={(next) => {
						onChange({ ...rest, model: next });
					}}
					onNone={() => {
						onChange(rest);
					}}
					value={model ?? null}
					variant="rows"
				/>
			</RowList>
			<p className={styles["quiet"]}>{t("modelHint")}</p>
		</div>
	);
}
