// The templates a person can start from: their own, the ones that come with the plugin, and one from a file.
import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import { DeleteIcon, DraftIcon, ErrorLine, SheetFrame, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useRef, useState } from "react";
import { Making, type Template } from "../contract.ts";
import { mostOf } from "./doing.ts";
import { Labelled } from "./labelled.tsx";
import { levelWords } from "./level-words.ts";
import styles from "./routines.module.css";
import { Section } from "./section.tsx";
import { readTemplate, SHIPPED } from "./templates.ts";
import { useWords } from "./words.ts";

const LISTS = ["kept", "brought"] as const;

const NONE = { kept: [], brought: [] } as const;

type Use = (template: Template) => void;

export function TemplateList({ onUse }: { readonly onUse: Use }): ReactNode {
	const t = useWords();
	const making = useHeld(Making, {}, LISTS);
	const action = useAction();
	const { kept, brought } = making.kind === "ready" ? making.held.data : NONE;

	const drop = async (id: string): Promise<void> => {
		if (making.kind === "ready") {
			await action.run(async (context) => making.held.plain.drop({ id }, context));
		}
	};

	const lend = async (id: string, lent: boolean): Promise<void> => {
		if (making.kind === "ready") {
			await action.run(async (context) => making.held.plain.lend({ id, lent }, context));
		}
	};

	return (
		<>
			{kept.length === 0 ? null : (
				<Section title={t("yours")}>
					<ul className={styles["list"]}>
						{kept.map(({ id, template, lent }) => (
							<Row
								key={id}
								lent={lent}
								onLend={(next) => {
									void lend(id, next);
								}}
								onDrop={() => {
									void drop(id);
								}}
								onUse={onUse}
								template={template}
							/>
						))}
					</ul>
					<ErrorLine text={action.error} />
				</Section>
			)}
			<Section title={t("toStartFrom")}>
				<ul className={styles["list"]}>
					{[...brought, ...SHIPPED].map((template) => (
						<Row key={template.name} onUse={onUse} template={template} />
					))}
				</ul>
			</Section>
			<p className={styles["quiet"]}>{t("templatesNote")}</p>
		</>
	);
}

function Row({
	template,
	onUse,
	onDrop,
	lent = false,
	onLend,
}: {
	readonly template: Template;
	readonly onUse: Use;
	readonly onDrop?: () => void;
	/** Agents may draft from it. */
	readonly lent?: boolean;
	readonly onLend?: (lent: boolean) => void;
}): ReactNode {
	const t = useWords();
	const { name, about, command, steps, blanks } = template;

	return (
		<li className={styles["template"]} data-routine-template={name}>
			<DraftIcon />
			<span className={styles["grow"]}>
				<b>{name}</b>
				<p className={styles["quiet"]}>{about}</p>
				{onLend === undefined ? null : (
					<label className={styles["lend"]} title={t("agentsMayUseHint")}>
						<input
							checked={lent}
							onChange={(event) => {
								onLend(event.target.checked);
							}}
							type="checkbox"
						/>
						{t("agentsMayUse")}
					</label>
				)}
			</span>
			<span className={styles["quiet"]}>
				{command === undefined ? levelWords(mostOf(template), t).name : t("aCommand")}
				{steps === undefined ? null : <p>{t("stepsCount", steps.length)}</p>}
				{blanks.length === 0 ? null : <p>{t("asksForBlanks", blanks.map(({ label }) => label).join(", "))}</p>}
			</span>
			<span className={styles["actions"]}>
				{onDrop === undefined ? null : (
					<IconButton aria-label={t("remove")} hierarchy="tertiary" onClick={onDrop}>
						<DeleteIcon />
					</IconButton>
				)}
				<Button
					hierarchy="secondary"
					onClick={() => {
						onUse(template);
					}}
				>
					{t("useIt")}
				</Button>
			</span>
		</li>
	);
}

/** Takes a template from a file or as pasted text. */
export function ImportSheet({ onUse, onClose }: { readonly onUse: Use; readonly onClose: () => void }): ReactNode {
	const t = useWords();
	const [text, setText] = useState("");
	const [problem, setProblem] = useState<string>();
	const file = useRef<HTMLInputElement>(null);

	const use = (): void => {
		try {
			onUse(readTemplate(text));
		} catch (error) {
			setProblem(t("notTemplate", error instanceof Error ? error.message : String(error)));
		}
	};

	return (
		<SheetFrame onClose={onClose} title={t("importTemplate")}>
			<div className={styles["form"]}>
				<Labelled hint={t("templateTextHint")} label={t("templateText")}>
					{(id) => (
						<TextArea
							id={id}
							monospace
							onValueChange={(next) => {
								setText(next);
								setProblem(undefined);
							}}
							rows={10}
							value={text}
						/>
					)}
				</Labelled>
				<ErrorLine text={problem} />
				<div className={styles["actions"]}>
					<Button data-routine-import="" disabled={text.trim() === ""} onClick={use}>
						{t("useIt")}
					</Button>
					<Button hierarchy="tertiary" onClick={() => file.current?.click()}>
						{t("openFile")}
					</Button>
					<input
						accept=".json,application/json"
						aria-label={t("openFile")}
						hidden
						onChange={(event) => {
							void event.target.files?.[0]?.text().then(setText);
						}}
						ref={file}
						type="file"
					/>
				</div>
			</div>
		</SheetFrame>
	);
}
