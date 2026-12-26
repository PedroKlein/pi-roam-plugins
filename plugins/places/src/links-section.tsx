import { Button, ControlAndLabel, Dropdown, IconButton, Input, Stack } from "@earendil-works/elanor-react";
import {
	AddIcon,
	CloseIcon,
	ErrorLine,
	OpenInNewIcon,
	SheetFrame,
	useAction,
	useMessages,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { messages } from "../messages.ts";
import { repoWords, shownRepos } from "./connections.ts";
import { WEB_ADDRESS } from "./place-file.ts";
import styles from "./places.module.css";
import type { ReposHeld } from "./repos-section.tsx";
import { Section } from "./section.tsx";

/** The pages the workstream references, each opening in a new tab. */
export function LinksSection({ held }: { readonly held: ReposHeld }): JSX.Element {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const edit = held.can.edit;
	const { links } = held.data;

	return (
		<Section
			title={t("links")}
			actions={
				edit !== undefined && (
					<Button
						aria-label={t("addLink")}
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						onClick={() => {
							sheet.open("link");
						}}
					>
						{t("add")}
					</Button>
				)
			}
		>
			{links.length === 0 ? (
				<p className={styles["empty"]}>{t("noLinks")}</p>
			) : (
				<ul className={styles["list"]}>
					{links.map((link) => (
						<LinkRow key={link.url} held={held} link={link} />
					))}
				</ul>
			)}
			{sheet.isOpen("link") && edit !== undefined && (
				<AddLinkSheet
					held={held}
					edit={edit}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</Section>
	);
}

/** One page, opening in a new tab, with the repo it is about unless it stands under that repo. */
export function LinkRow({
	held,
	link: { url, name, reason, repo },
	underRepo = false,
}: {
	readonly held: ReposHeld;
	readonly link: ReposHeld["data"]["links"][number];
	readonly underRepo?: boolean;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const edit = held.can.edit;
	const about = repo === undefined || underRepo ? [] : [repoWords(repo).name];

	return (
		<li className={styles["pageLink"]}>
			<a className={styles["row"]} href={url} rel="noreferrer" target="_blank" title={url}>
				<span className={styles["grow"]}>
					<strong>{name}</strong>{" "}
					<span className={styles["quiet"]}>{[...about, URL.parse(url)?.host].join(", ")}</span>
					{reason !== "" && <span className={styles["hitDetail"]}>{reason}</span>}
					{action.error !== undefined && <ErrorLine text={action.error} />}
				</span>
				<OpenInNewIcon />
			</a>
			{edit !== undefined && (
				<IconButton
					aria-label={t("removeLink", name)}
					hierarchy="tertiary"
					onClick={() => void action.run(async (ctx) => edit.unreferLink({ url }, ctx))}
				>
					<CloseIcon />
				</IconButton>
			)}
		</li>
	);
}

function AddLinkSheet({
	held,
	edit,
	onClose,
}: {
	readonly held: ReposHeld;
	readonly edit: NonNullable<ReposHeld["can"]["edit"]>;
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [url, setUrl] = useState("");
	const [name, setName] = useState("");
	const [reason, setReason] = useState("");
	const [repo, setRepo] = useState("");
	const { repos, references, connections } = held.data;
	const shown = shownRepos(repos, references, connections);

	const choices = [
		{ value: "", label: t("wholeWorkstream") },
		...shown.map((value) => ({ value, label: repoWords(value).name })),
	];

	const address = url.trim();
	const wrong = address !== "" && !WEB_ADDRESS.test(address);

	const add = async (): Promise<void> => {
		const link = { url: address, name: name.trim(), reason: reason.trim(), ...(repo !== "" && { repo }) };
		const result = await action.run(async (ctx) => edit.referLink(link, ctx));

		if (result.kind === "done") {
			onClose();
		}
	};

	return (
		<SheetFrame title={t("addLink")} onClose={onClose}>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void add();
				}}
			>
				<Stack align="stretch" gap="medium">
					<p className={styles["quiet"]}>{t("addLinkLead")}</p>
					<ControlAndLabel label={t("address")}>
						<Input autoFocus placeholder="https://" value={url} onValueChange={setUrl} />
					</ControlAndLabel>
					<ControlAndLabel label={t("name")}>
						<Input value={name} onValueChange={setName} />
					</ControlAndLabel>
					<ControlAndLabel label={t("connectReason")}>
						<Input value={reason} onValueChange={setReason} />
					</ControlAndLabel>
					{shown.length > 0 && (
						<ControlAndLabel label={t("linkAbout")}>
							<Dropdown.Root<string>
								items={choices}
								value={repo}
								onValueChange={(value) => {
									setRepo(value ?? "");
								}}
							>
								<Dropdown.Trigger aria-label={t("linkAbout")}>
									<Dropdown.Value />
									<Dropdown.Icon />
								</Dropdown.Trigger>
								<Dropdown.Portal>
									<Dropdown.Positioner>
										<Dropdown.Popup>
											<Dropdown.List>
												{choices.map(({ value, label }) => (
													<Dropdown.Item key={value} value={value}>
														<Dropdown.ItemText>{label}</Dropdown.ItemText>
														<Dropdown.ItemIndicator />
													</Dropdown.Item>
												))}
											</Dropdown.List>
										</Dropdown.Popup>
									</Dropdown.Positioner>
								</Dropdown.Portal>
							</Dropdown.Root>
						</ControlAndLabel>
					)}
					<Button
						className={styles["ownWidth"]}
						disabled={address === "" || wrong || name.trim() === ""}
						pending={action.pending}
						type="submit"
					>
						{t("add")}
					</Button>
					{(wrong || action.error !== undefined) && <ErrorLine text={action.error ?? t("addressWrong")} />}
				</Stack>
			</form>
		</SheetFrame>
	);
}
