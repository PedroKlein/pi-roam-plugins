// How the containers are made, as a form: when it is added to a place, and in its settings.
import { Button, Input } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	type MakeProps,
	PickRow,
	RowList,
	RowNote,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Containers, Engine, Making } from "../contract.ts";
import { messages } from "../messages.ts";

export const READ = ["making"] as const;

const FIRST: Making = { image: "node:24", engine: { kind: "docker" } };

/** Says how, when it is added. */
export function MakeContainers({ onState, blocked, prefill }: MakeProps<Making>): ReactNode {
	const [making, setMaking] = useState<Making>({ ...FIRST, ...prefill });
	const missing = useMissing(making);

	useMakeState(
		onState,
		() => (missing === undefined ? { kind: "ready", input: making } : { kind: "missing", line: missing }),
		[making, missing],
	);

	return <Fields disabled={blocked} making={making} onChange={setMaking} />;
}

/** Says how, and changes it for the next runs. */
export function ContainersSettings({ held, readOnly }: ThingSettingsProps<typeof Containers, typeof READ>): ReactNode {
	const { t } = useMessages(messages);
	const kept = held.data.making;
	const [making, setMaking] = useState<Making>(kept);
	const missing = useMissing(making);
	const edit = readOnly ? undefined : held.can.edit;
	const action = useAction(edit);
	const same = JSON.stringify(making) === JSON.stringify(kept);

	return (
		<div data-containers-settings="">
			<Fields disabled={edit === undefined} making={making} onChange={setMaking} />
			<ErrorLine text={action.error} />
			{edit === undefined || same ? null : (
				<Button
					disabled={missing !== undefined}
					onClick={() => void action.run(async (context) => edit.setMaking(making, context))}
					pending={action.pending}
				>
					{t("save")}
				</Button>
			)}
		</div>
	);
}

function useMissing({ image, engine }: Making): string | undefined {
	const { t } = useMessages(messages);

	if (image === "") {
		return t("needsImage");
	}

	return engine.kind === "kubernetes" && (engine.context === "" || engine.namespace === "")
		? t("needsContext")
		: undefined;
}

function Fields({
	making,
	onChange,
	disabled,
}: {
	readonly making: Making;
	readonly onChange: (making: Making) => void;
	readonly disabled: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const { image, engine } = making;

	const field = (label: string, value: string, change: (value: string) => void): ReactNode => (
		<ValueRow
			control={
				<Input
					aria-label={label}
					disabled={disabled}
					maxLength={253}
					onValueChange={(next) => {
						change(next.trim());
					}}
					value={value}
				/>
			}
			label={label}
		/>
	);

	return (
		<>
			<RowList>
				{field(t("image"), image, (next) => {
					onChange({ ...making, image: next });
				})}
				<PickRow<Engine["kind"]>
					description={engine.kind === "docker" ? t("dockerHint") : t("kubernetesHint")}
					label={t("engine")}
					onPick={(kind) => {
						onChange({
							image,
							engine: kind === "docker" ? { kind } : { kind, context: "", namespace: "default" },
						});
					}}
					options={[
						{ value: "docker", label: t("docker") },
						{ value: "kubernetes", label: t("kubernetes") },
					]}
					value={engine.kind}
				/>
				{engine.kind === "kubernetes" ? (
					<>
						{field(t("context"), engine.context, (context) => {
							onChange({ image, engine: { ...engine, context } });
						})}
						{field(t("namespace"), engine.namespace, (namespace) => {
							onChange({ image, engine: { ...engine, namespace } });
						})}
					</>
				) : null}
			</RowList>
			<RowNote>{`${t("about")} ${t("imageHint")}`}</RowNote>
		</>
	);
}
