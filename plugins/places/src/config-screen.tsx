import { Markdown } from "@earendil-works/elanor-markdown/react";
import {
	Button,
	Card,
	Chip,
	Collapsible,
	Heading,
	InlineCode,
	KeyValue,
	Stack,
	Strong,
	Text,
} from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useState } from "react";
import type { ConfigKind, ConfigLayer } from "../contract.ts";
import { messages } from "../messages.ts";

type Layer = Static<typeof ConfigLayer>;

type Held = Pick<ThingViewProps<typeof ConfigKind, ["folder", "report"]>, "held">["held"];

/**
 * The config folder: where it is, Apply place.json with its last report, and what a session here gets, level by level
 * from the top down to this place: each level's instructions, skills, references and connections, and this place's
 * `place.json`.
 */
export function ConfigScreen({ held }: { readonly held: Held }): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { folder, report } = held.data;
	const read = held.can.read;
	const edit = held.can.edit;

	const [loaded, setLoaded] = useState<{ readonly key: string; readonly layers: readonly Layer[] } | undefined>(
		undefined,
	);

	const [reloads, setReloads] = useState(0);
	// What a session gets changes with the folder, an apply, or an Apply here.
	const key = `${folder}|${String(report.at)}|${String(reloads)}`;

	useEffect(() => {
		if (read === undefined) {
			return;
		}

		let live = true;

		void action
			.overlap(async (ctx) => read.layers(ctx))
			.then((result) => {
				if (live && result.kind === "done") {
					setLoaded({ key, layers: result.value });
				}
			});

		return () => {
			live = false;
		};
	}, [read, action, key]);

	const apply = async (): Promise<void> => {
		if (edit !== undefined) {
			await action.run(async (ctx) => edit.apply(ctx));
			setReloads((n) => n + 1);
		}
	};

	const layers = loaded?.layers;
	const here = layers?.find((layer) => layer.here);

	return (
		<Stack gap="large">
			<Card>
				<Stack gap="medium">
					<KeyValue.Grid>
						<KeyValue.Key>{t("folder")}</KeyValue.Key>
						<KeyValue.Value>
							<InlineCode>{folder}</InlineCode>
						</KeyValue.Value>
						{report.at > 0 && (
							<>
								<KeyValue.Key>{t("lastApply")}</KeyValue.Key>
								<KeyValue.Value>{new Date(report.at).toLocaleString()}</KeyValue.Value>
							</>
						)}
					</KeyValue.Grid>
					{report.at > 0 && (
						<Stack gap="xSmall">
							{report.applied.length === 0 && report.problems.length === 0 && <Text>{t("nothingApplied")}</Text>}
							{report.applied.map((line) => (
								<Text key={line}>✓ {line}</Text>
							))}
							{report.problems.map((line) => (
								<Text key={line}>⚠ {line}</Text>
							))}
						</Stack>
					)}
					{edit !== undefined && (
						<Stack direction="row">
							<Button pending={action.pending} onClick={() => void apply()}>
								{t("sync")}
							</Button>
						</Stack>
					)}
				</Stack>
			</Card>

			<Stack gap="small">
				<Heading level={2}>{t("whatSessionsGet")}</Heading>
				<Text>{t("layersNote")}</Text>
			</Stack>

			{layers === undefined && <Text>…</Text>}
			{layers?.length === 0 && <Text>{t("noLayers")}</Text>}
			{layers?.map((layer) => (
				<LayerCard key={layer.workspace} layer={layer} />
			))}

			{here !== undefined && here.placeJson !== "" && (
				<Card>
					<Collapsible.Root>
						<Collapsible.Trigger>
							<Heading level={3}>place.json</Heading>
						</Collapsible.Trigger>
						<Collapsible.Panel>
							<Markdown text={`\`\`\`json\n${here.placeJson.trim()}\n\`\`\``} />
						</Collapsible.Panel>
					</Collapsible.Root>
				</Card>
			)}

			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Stack>
	);
}

/** One level: its name and folder, its instructions (open for this place, folded for those above), skills and links. */
function LayerCard({ layer }: { readonly layer: Layer }): JSX.Element {
	const { t } = useMessages(messages);
	const offered = layer.skills.filter((s) => s.manual !== true);
	const manual = layer.skills.filter((s) => s.manual === true);

	const instructions =
		layer.instructions.trim() === "" ? <Text>{t("noInstructions")}</Text> : <Markdown text={layer.instructions} />;

	return (
		<Card>
			<Stack gap="medium">
				<Stack direction="row" gap="small" align="center" wrap="wrap">
					<Heading level={3}>{layer.name}</Heading>
					<Chip.Root variant="soft" density="compact">
						<Chip.Label>{layer.kind === "workstream" ? t("workstream") : t("profile")}</Chip.Label>
					</Chip.Root>
					<Chip.Root variant={layer.here ? "soft" : "outline"} density="compact" semantic="positive">
						<Chip.Label>{layer.here ? t("thisPlace") : t("fromAbove")}</Chip.Label>
					</Chip.Root>
				</Stack>
				<InlineCode>{layer.folder}</InlineCode>

				<Collapsible.Root defaultOpen={layer.here}>
					<Collapsible.Trigger>
						<Strong>{t("instructionsTitle")}</Strong>
					</Collapsible.Trigger>
					<Collapsible.Panel>{instructions}</Collapsible.Panel>
				</Collapsible.Root>

				{layer.skills.length > 0 && (
					<Collapsible.Root defaultOpen={layer.here}>
						<Collapsible.Trigger>
							<Strong>{t("skillsTitle", String(layer.skills.length))}</Strong>
						</Collapsible.Trigger>
						<Collapsible.Panel>
							<Stack gap="small">
								{offered.map((skill) => (
									<Text key={skill.path}>
										<Strong>{skill.name}</Strong> — {skill.description}
									</Text>
								))}
								{manual.map((skill) => (
									<Stack key={skill.path} direction="row" gap="small" align="center" wrap="wrap">
										<Strong>{skill.name}</Strong>
										<Chip.Root variant="outline" density="compact" semantic="warning">
											<Chip.Label>{t("askOnly")}</Chip.Label>
										</Chip.Root>
										<Text>{skill.description}</Text>
									</Stack>
								))}
							</Stack>
						</Collapsible.Panel>
					</Collapsible.Root>
				)}

				{layer.references.length > 0 && (
					<Stack gap="xSmall">
						<Strong>{t("references")}</Strong>
						{layer.references.map((r) => (
							<Text key={r.repo}>
								<InlineCode>{r.repo}</InlineCode>
								{r.reason === "" ? "" : ` — ${r.reason}`}
							</Text>
						))}
					</Stack>
				)}

				{layer.connections.length > 0 && (
					<Stack gap="xSmall">
						<Strong>{t("connections")}</Strong>
						{layer.connections.map((c) => (
							<Text key={`${c.from} ${c.kind} ${c.to}`}>
								<InlineCode>{c.from}</InlineCode> {c.kind} <InlineCode>{c.to}</InlineCode>
								{c.note === "" ? "" : ` — ${c.note}`}
							</Text>
						))}
					</Stack>
				)}
			</Stack>
		</Card>
	);
}
