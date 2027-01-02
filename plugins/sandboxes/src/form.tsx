// What a sandbox is made of, as a form: when it is added to a place, and in its settings.
import { Button, Input, TextArea } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	type MakeProps,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { MachineSettingsExtras } from "@earendil-works/pi-roam/v1/web/environments";
import { type ReactNode, useState } from "react";
import { FIRST_MAKING, type Making, type RunnerNow, type Sandbox } from "../contract.ts";
import { messages } from "../messages.ts";
import { RunsOn } from "./runs-on.tsx";
import styles from "./sandboxes.module.css";

export const READ = ["making", "runners"] as const;

/** A making as it is typed. */
interface Draft extends Pick<Making, "image" | "setup" | "start" | "copies" | "returns" | "anyone" | "runner"> {
	readonly also: string;
	readonly cpus: string;
	readonly memoryGb: string;
	readonly stopMinutes: string;
}

const draftOf = (making: Making): Draft => ({
	...making,
	also: making.also.join("\n"),
	cpus: String(making.cpus),
	memoryGb: String(making.memoryGb),
	stopMinutes: String(making.stopMinutes),
});

/** `undefined` while it isn't one. */
function makingOf(draft: Draft): Making | undefined {
	const cpus = Number(draft.cpus);
	const memoryGb = Number(draft.memoryGb);
	const stopMinutes = Number(draft.stopMinutes);
	const image = draft.image.trim();
	const isGood = image !== "" && cpus >= 0.5 && memoryGb >= 0.5 && stopMinutes >= 1 && Number.isInteger(stopMinutes);

	const also = draft.also
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "");

	return isGood ? { ...draft, image, also, cpus, memoryGb, stopMinutes } : undefined;
}

export function MakeSandbox({ onState, blocked, prefill }: MakeProps<Making>): ReactNode {
	const { t } = useMessages(messages);
	const [draft, setDraft] = useState(() => draftOf({ ...FIRST_MAKING, ...prefill }));

	useMakeState(onState, () => {
		const input = makingOf(draft);

		return input === undefined ? { kind: "missing", line: t("badMaking") } : { kind: "ready", input };
	}, [draft, t]);

	return (
		<div className={styles["settings"]}>
			<p className={styles["quiet"]}>{t("about")}</p>
			<Fields draft={draft} known={undefined} onChange={blocked ? undefined : setDraft} />
		</div>
	);
}

export function SandboxSettings({
	held,
	thing,
	workspace,
	readOnly,
}: ThingSettingsProps<typeof Sandbox, typeof READ>): ReactNode {
	const { t } = useMessages(messages);
	const kept = held.data.making;
	const [typed, setTyped] = useState<Draft>();
	const [isTried, setTried] = useState(false);
	const draft = typed ?? draftOf(kept);
	const making = makingOf(draft);
	const edit = readOnly ? undefined : held.can.edit;
	const saving = useAction(edit);
	const trying = useAction(edit);

	return (
		<div className={styles["settings"]} data-sandbox-settings="">
			<p className={styles["quiet"]}>{t("about")}</p>
			<Fields
				draft={draft}
				known={held.data.runners}
				onChange={
					edit &&
					((next) => {
						setTyped(next);
						setTried(false);
					})
				}
			/>
			<ErrorLine text={saving.error ?? trying.error} />
			{edit === undefined ? null : (
				<div className={styles["actions"]}>
					<Button
						data-save=""
						disabled={
							making === undefined ||
							typed === undefined ||
							JSON.stringify(typed) === JSON.stringify(draftOf(kept))
						}
						onClick={() =>
							void saving.run(async (ctx) => {
								if (making !== undefined) {
									await edit.setMaking(making, ctx);
									setTyped(undefined);
								}
							})
						}
						pending={saving.pending}
					>
						{t("save")}
					</Button>
					<Button
						data-try=""
						disabled={making === undefined}
						hierarchy="secondary"
						onClick={() =>
							void trying.run(async (ctx) => {
								setTried(false);

								if (making !== undefined) {
									await edit.prepare(making, ctx);
									setTried(true);
								}
							})
						}
						pending={trying.pending}
					>
						{t("tryIt")}
					</Button>
					<output className={styles["quiet"]}>
						{trying.pending ? t("trying") : null}
						{isTried ? t("tried") : null}
					</output>
				</div>
			)}
			<MachineSettingsExtras machine={thing} readOnly={readOnly} workspace={workspace} />
		</div>
	);
}

function Fields({
	draft,
	known,
	onChange,
}: {
	readonly draft: Draft;
	readonly known: readonly RunnerNow[] | undefined;
	readonly onChange: ((draft: Draft) => void) | undefined;
}): ReactNode {
	const { t } = useMessages(messages);

	const change = (part: Partial<Draft>): void => {
		onChange?.({ ...draft, ...part });
	};

	const number = (name: "cpus" | "memoryGb" | "stopMinutes", label: string): ReactNode => (
		<div className={styles["number"]}>
			<Input
				aria-label={label}
				disabled={onChange === undefined}
				inputMode="decimal"
				maxLength={6}
				onValueChange={(value) => {
					change({ [name]: value });
				}}
				value={draft[name]}
			/>
			<span aria-hidden="true">{label}</span>
		</div>
	);

	const text = (name: "setup" | "start" | "also", label: string, rows: number): ReactNode => (
		<TextArea
			aria-label={label}
			className={styles["mono"]}
			disabled={onChange === undefined}
			onValueChange={(value) => {
				change({ [name]: value });
			}}
			rows={rows}
			spellCheck={false}
			value={draft[name]}
		/>
	);

	const check = (name: "copies" | "returns" | "anyone", label: string): ReactNode => (
		<label className={styles["check"]}>
			<input
				checked={draft[name]}
				data-check={name}
				disabled={onChange === undefined || (name !== "copies" && !draft.copies)}
				onChange={(event) => {
					change({ [name]: event.currentTarget.checked });
				}}
				type="checkbox"
			/>
			{label}
		</label>
	);

	return (
		<div>
			<Field hint={t("imageHint")} label={t("image")}>
				<Input
					aria-label={t("image")}
					className={styles["mono"]}
					disabled={onChange === undefined}
					maxLength={300}
					onValueChange={(image) => {
						change({ image });
					}}
					spellCheck={false}
					value={draft.image}
				/>
			</Field>
			<Field hint={t("setupHint")} label={t("setup")}>
				{text("setup", t("setup"), 4)}
			</Field>
			<Field hint={t("startHint")} label={t("start")}>
				{text("start", t("start"), 2)}
			</Field>
			<Field hint={t("alsoHint")} label={t("also")}>
				{text("also", t("also"), 2)}
			</Field>
			<Field hint={t("limitsHint")} label={t("limits")}>
				<div className={styles["numbers"]}>
					{number("cpus", t("cpus"))}
					{number("memoryGb", t("memory"))}
					{number("stopMinutes", t("stops"))}
				</div>
			</Field>
			<Field hint={t("copiesHint")} label={t("code")}>
				<div className={styles["checks"]}>
					{check("copies", t("copies"))}
					{check("returns", t("returns"))}
					{check("anyone", t("anyone"))}
				</div>
			</Field>
			<Field hint={t("runsOnHint")} label={t("runsOn")}>
				<RunsOn
					known={known}
					onChange={
						onChange &&
						((runner) => {
							change({ runner });
						})
					}
					value={draft.runner}
				/>
			</Field>
		</div>
	);
}

function Field({
	label,
	hint,
	children,
}: {
	readonly label: string;
	readonly hint: string;
	readonly children: ReactNode;
}): ReactNode {
	return (
		<div className={styles["field"]}>
			<div>
				<strong>{label}</strong>
				<p className={styles["quiet"]}>{hint}</p>
			</div>
			{children}
		</div>
	);
}
