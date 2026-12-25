import { Button, Heading, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import type { ConfigKind } from "../contract.ts";
import { messages } from "../messages.ts";

interface Prompt {
	readonly instructions: string;
	readonly skills: readonly { readonly name: string; readonly description: string; readonly path: string }[];
}

/** The config folder: where it is, what it gives the agents, and Apply place.json with its last report. */
export function ConfigScreen({
	held,
}: Pick<ThingViewProps<typeof ConfigKind, ["folder", "report"]>, "held">): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { folder, report } = held.data;
	const read = held.can.read;
	const edit = held.can.edit;
	const [prompt, setPrompt] = useState<Prompt | undefined>(undefined);

	const load = async (): Promise<void> => {
		if (read === undefined) {
			return;
		}

		const result = await action.run(async (ctx) => read.prompt(ctx));

		if (result.kind === "done") {
			setPrompt(result.value);
		}
	};

	return (
		<Stack gap="medium">
			<Text>
				{t("folder")}: {folder}
			</Text>
			{edit !== undefined && (
				<Button pending={action.pending} onClick={() => void action.run(async (ctx) => edit.apply(ctx))}>
					{t("sync")}
				</Button>
			)}
			{report.at > 0 && (
				<Stack gap="small">
					<Text>{t("syncedAt", new Date(report.at).toLocaleString())}</Text>
					{report.applied.length === 0 && report.problems.length === 0 && <Text>{t("nothingApplied")}</Text>}
					{report.applied.map((line) => (
						<Text key={line}>✓ {line}</Text>
					))}
					{report.problems.map((line) => (
						<Text key={line}>⚠ {line}</Text>
					))}
				</Stack>
			)}
			<Button hierarchy="secondary" onClick={() => void load()}>
				{t("preview")}
			</Button>
			{prompt !== undefined && (
				<Stack gap="small">
					<Heading level={3}>instructions.md</Heading>
					<Text>{prompt.instructions === "" ? "—" : prompt.instructions}</Text>
					<Heading level={3}>skills/</Heading>
					{prompt.skills.map((skill) => (
						<Text key={skill.path}>
							{skill.name}: {skill.description}
						</Text>
					))}
				</Stack>
			)}
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Stack>
	);
}
