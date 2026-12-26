import { Button, ControlAndLabel, Dropdown, Input, Stack } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ChevronRightIcon,
	ErrorLine,
	FolderOpenIcon,
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { messages } from "../messages.ts";
import { JoinLines } from "./join-lines.tsx";
import { type Join, joinsAt, linkCount, type PlaceNode } from "./joins.ts";
import styles from "./places.module.css";
import type { ReposHeld } from "./repos-section.tsx";
import { Section } from "./section.tsx";
import { useConnectionWords } from "./words.ts";

/** The workstreams this one connects with, either way, each opening to what joins them. */
export function ConnectedSection({
	workspace,
	places,
	joins,
	held,
}: {
	readonly workspace: WorkspaceId;
	readonly places: readonly PlaceNode[];
	readonly joins: readonly Join[];
	readonly held: ReposHeld;
}): JSX.Element {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const action = useAction(held);
	const edit = held.can.edit;
	const byId = new Map(places.map((p) => [p.workspace, p]));
	const connected = joinsAt(workspace, joins);
	const others = places.filter((p) => p.kind === "workstream" && p.workspace !== workspace);

	return (
		<Section
			title={t("connectedWorkstreams")}
			actions={
				edit !== undefined &&
				others.length > 0 && (
					<Button
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						onClick={() => {
							sheet.open("connect");
						}}
					>
						{t("connect")}
					</Button>
				)
			}
		>
			{connected.length === 0 ? (
				<p className={styles["empty"]}>{t("noConnected")}</p>
			) : (
				<ul className={styles["list"]}>
					{connected.map(({ other, joins: between }) => {
						const name = byId.get(other)?.name ?? "";

						return (
							<ConnectedRow
								key={other}
								workspace={other as WorkspaceId}
								name={name}
								joins={between}
								onRemove={(join) =>
									edit === undefined || join.from !== workspace
										? undefined
										: {
												label: t("disconnectWorkstream", name),
												run: () => {
													void action.run(async (ctx) =>
														edit.unreferWorkstream({ workstream: other }, ctx),
													);
												},
											}
								}
							/>
						);
					})}
				</ul>
			)}
			{action.error !== undefined && <ErrorLine text={action.error} />}
			{sheet.isOpen("connect") && edit !== undefined && (
				<ConnectSheet
					held={held}
					edit={edit}
					others={others}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</Section>
	);
}

function ConnectedRow({
	workspace,
	name,
	joins,
	onRemove,
}: {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly joins: readonly Join[];
	readonly onRemove: Parameters<typeof JoinLines>[0]["onRemove"];
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const words = useConnectionWords();
	const [open, setOpen] = useState(false);
	const first = joins.flatMap((j) => j.connections)[0];
	const count = linkCount(joins);
	const reason = joins.find((j) => j.reason !== undefined && j.reason !== "")?.reason ?? t("byHand");

	return (
		<li>
			<button
				aria-expanded={open}
				className={styles["row"]}
				type="button"
				onClick={() => {
					setOpen(!open);
				}}
			>
				<FolderOpenIcon className={styles["quiet"]} />
				<span className={styles["grow"]}>
					<strong>{name}</strong>
					{!open && (
						<span className={styles["hitDetail"]}>{first === undefined ? reason : words(first).join(" ")}</span>
					)}
				</span>
				{count > 0 && <span className={styles["quiet"]}>{t("connectionCount", count)}</span>}
				<ChevronRightIcon className={styles["chevron"]} />
			</button>
			{open && (
				<div className={styles["connected"]}>
					<JoinLines joins={joins} onRemove={onRemove} />
					<a className={styles["open"]} href={links.href({ kind: "workspace", workspace })}>
						{t("open", name)}
					</a>
				</div>
			)}
		</li>
	);
}

function ConnectSheet({
	held,
	edit,
	others,
	onClose,
}: {
	readonly held: ReposHeld;
	readonly edit: NonNullable<ReposHeld["can"]["edit"]>;
	readonly others: readonly PlaceNode[];
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [workstream, setWorkstream] = useState(others[0]?.workspace ?? "");
	const [reason, setReason] = useState("");

	const connect = async (): Promise<void> => {
		const result = await action.run(async (ctx) => edit.referWorkstream({ workstream, reason: reason.trim() }, ctx));

		if (result.kind === "done") {
			onClose();
		}
	};

	return (
		<SheetFrame title={t("connectWorkstream")} onClose={onClose}>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void connect();
				}}
			>
				<Stack align="stretch" gap="medium">
					<p className={styles["quiet"]}>{t("connectLead")}</p>
					<ControlAndLabel label={t("workstream")}>
						<Dropdown.Root<string>
							items={others.map((p) => ({ value: p.workspace, label: p.name }))}
							value={workstream}
							onValueChange={(value) => {
								setWorkstream(value ?? "");
							}}
						>
							<Dropdown.Trigger aria-label={t("workstream")}>
								<Dropdown.Value />
								<Dropdown.Icon />
							</Dropdown.Trigger>
							<Dropdown.Portal>
								<Dropdown.Positioner>
									<Dropdown.Popup>
										<Dropdown.List>
											{others.map((p) => (
												<Dropdown.Item key={p.workspace} value={p.workspace}>
													<Dropdown.ItemText>{p.name}</Dropdown.ItemText>
													<Dropdown.ItemIndicator />
												</Dropdown.Item>
											))}
										</Dropdown.List>
									</Dropdown.Popup>
								</Dropdown.Positioner>
							</Dropdown.Portal>
						</Dropdown.Root>
					</ControlAndLabel>
					<ControlAndLabel label={t("connectReason")}>
						<Input value={reason} onValueChange={setReason} />
					</ControlAndLabel>
					<Button className={styles["ownWidth"]} pending={action.pending} type="submit">
						{t("connect")}
					</Button>
					{action.error !== undefined && <ErrorLine text={action.error} />}
				</Stack>
			</form>
		</SheetFrame>
	);
}
