import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { type GroupId, PickerList, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	RowHeading,
	RowList,
	RowNote,
	SheetFrame,
	type ThingSettingsProps,
	useHeld,
	useMe,
	useMessages,
	useNarrowViewport,
	useSheet,
	ValueRow,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { SettingsDetailSheet } from "@earendil-works/pi-roam/v1/web/things";
import { type ReactNode, useState } from "react";
import { BACK_KEY, LINK_PATH, type OidcSettings } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./settings.module.css";

const FILE = "pedroklein.oidc.json";
/** As many as `PROVIDERS_MAX` on the server. */
const PROVIDERS_MAX = 16;

const LIST = ["list"] as const;

type Props = ThingSettingsProps<typeof OidcSettings, readonly ["setup"]>;
type Setup = Props["held"]["data"]["setup"];
type Provider = Setup["providers"][number];
type Problem = Provider["problems"][number];

/** What the file says and how it goes: the providers, what holds for everyone, and the owner's own account. */
export function OidcSettingsPart({ held, workspace }: Props): ReactNode {
	const { file, providers, hours, onlyOwners, owner } = held.data.setup;
	const { t } = useMessages(messages);
	const me = useMe();
	const sheet = useSheet();
	const isNarrow = useNarrowViewport();
	const [open, setOpen] = useState<string>();
	const opened = sheet.isOpen("provider") ? providers.find(({ key }) => key === open) : undefined;

	if (file === "none") {
		return <RowNote>{t("noFile", FILE)}</RowNote>;
	}

	const peopleOf = (provider: Provider): ReactNode => {
		if (!isBroken(provider)) {
			return t("people", provider.people);
		}

		return isNarrow ? undefined : <Bad>{t("nobodySignsIn")}</Bad>;
	};

	const whoUses = t(onlyOwners ? "onlyOwners" : "roamDecides");

	const addAccount = (): void => {
		sessionStorage.setItem(BACK_KEY, window.location.href);
		window.location.assign(LINK_PATH);
	};

	const linked = providers.filter((provider) => provider.linked).map(({ title }) => title);

	return (
		<Stack align="stretch" gap="small">
			{file === "read" ? null : <RowNote>{t(file, FILE)}</RowNote>}
			<RowHeading>{t("providers")}</RowHeading>
			<RowList>
				{providers.map((provider) => (
					<ValueRow
						description={
							isNarrow && isBroken(provider) ? (
								<Bad>{t("nobodySignsIn")}</Bad>
							) : (
								t("summary", provider.host, provider.groups.length)
							)
						}
						key={provider.key}
						label={provider.title}
						onChoose={() => {
							setOpen(provider.key);
							sheet.open("provider");
						}}
						value={peopleOf(provider)}
					/>
				))}
			</RowList>
			<RowHeading>{t("everyone")}</RowHeading>
			<RowList>
				<ValueRow label={t("lasts")} value={t("hours", hours)} />
				<ValueRow label={t("links")} value={t("off")} />
			</RowList>
			<RowHeading>{t("thisDevice")}</RowHeading>
			<RowList>
				<ValueRow
					description={onlyOwners ? t("onlyOwnersHint") : undefined}
					label={isNarrow ? whoUses : t("whoUses")}
					value={isNarrow ? undefined : whoUses}
				/>
			</RowList>
			{me?.kind === "person" && me.person === owner ? (
				<>
					<RowHeading>{t("you")}</RowHeading>
					<RowList>
						<ValueRow
							description={linked.length === 0 ? t("yourAccountHint") : t("linked", linked.join(", "))}
							label={isNarrow ? t("link") : t("yourAccount")}
							{...(isNarrow
								? { onChoose: addAccount }
								: {
										control: (
											<Button hierarchy="secondary" onClick={addAccount}>
												{t("link")}
											</Button>
										),
									})}
						/>
					</RowList>
				</>
			) : null}
			<RowNote>{t("help", FILE)}</RowNote>
			{opened === undefined ? null : (
				<ProviderSheet
					onClose={() => {
						sheet.close();
					}}
					provider={opened}
					workspace={workspace}
				/>
			)}
		</Stack>
	);
}

function ProviderSheet({
	provider,
	workspace,
	onClose,
}: {
	readonly provider: Provider;
	readonly workspace: WorkspaceId;
	readonly onClose: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const Frame = useNarrowViewport() ? SettingsDetailSheet : SheetFrame;
	const { title, host, answers, askedAt, problems, groups } = provider;
	const time = askedAt === null ? undefined : new Date(askedAt).toLocaleTimeString([], { timeStyle: "short" });
	const picker = useHeld(PickerList, { workspace, purpose: "people" }, LIST);
	const known = picker.kind === "ready" ? picker.held.data.list.rows : [];

	const peopleIn = (claim: string, group: GroupId): string => {
		const members = known.find(({ party }) => party.kind === "group" && party.group === group)?.members;

		return members === undefined ? claim : t("groupHint", claim, members);
	};

	const answered = answers === false ? "silent" : "answers";
	const status = t(answers === null ? "notAsked" : answered);

	return (
		<Frame onClose={onClose} title={title}>
			<Stack align="stretch" gap="small">
				{problems.length === 0 ? null : (
					<>
						<RowHeading>{t(isBroken(provider) ? "nobodySignsIn" : "problems")}</RowHeading>
						<RowList>
							{problems.map((problem) => (
								<ProblemRow key={JSON.stringify(problem)} problem={problem} />
							))}
						</RowList>
						{isBroken(provider) ? <RowNote>{t("stillWorking")}</RowNote> : null}
					</>
				)}
				<RowHeading>{t("provider")}</RowHeading>
				<RowList>
					<ValueRow
						description={time === undefined ? undefined : t("asked", time)}
						label={host}
						value={answers === false ? <Bad>{status}</Bad> : status}
					/>
				</RowList>
				<RowHeading>{t("groups")}</RowHeading>
				<RowList>
					{groups.map(({ claim, name, role, group }) => (
						<ValueRow
							description={group === null ? t("groupEmpty", claim) : peopleIn(claim, group)}
							key={claim}
							label={name}
							value={role === null ? t("inShare") : t("roleAt", t(role))}
						/>
					))}
				</RowList>
				<RowNote>{t("rolesHelp")}</RowNote>
			</Stack>
		</Frame>
	);
}

function ProblemRow({ problem }: { readonly problem: Problem }): ReactNode {
	const { t } = useMessages(messages);

	const [title, hint] = ((): readonly [string, string] => {
		switch (problem.kind) {
			case "bad-key":
				return [t("badKey"), t("badKeyHint")];

			case "too-many":
				return [t("tooMany", PROVIDERS_MAX), t("tooManyHint")];

			case "no-groups":
				return [t("noGroupsTitle"), t("noGroupsHint")];

			case "no-secret":
				return [t("noSecret"), t("noSecretHint", problem.what)];

			case "same-name":
				return [t("sameName"), t("sameNameHint", problem.what)];
		}
	})();

	return <ValueRow Icon={BadIcon} description={hint} label={title} />;
}

const Bad = ({ children }: { readonly children: ReactNode }): ReactNode => (
	<Text className={styles["bad"]} render={<span />}>
		{children}
	</Text>
);

const BadIcon = (): ReactNode => (
	<span className={styles["bad"]}>
		<WarningIcon />
	</span>
);

/** A sign-in without groups is one person's; anything else keeps everyone out. */
const isBroken = ({ problems }: Provider): boolean => problems.some(({ kind }) => kind !== "no-groups");
