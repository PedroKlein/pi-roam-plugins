import type { Static, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	LockIcon,
	RowList,
	SheetFrame,
	SwitchRow,
	useAction,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { Composer, TranscriptColumn } from "@earendil-works/pi-roam/v1/web/transcript";
import { type JSX, useEffect, useMemo, useState } from "react";
import type { StartRules as StartRulesSchema } from "../contract.ts";
import { messages } from "../messages.ts";
import { useOverlap } from "./overlap.ts";
import type { IndexHeld } from "./place-screen.tsx";
import styles from "./places.module.css";
import { reposNamed } from "./start-repo.ts";

type StartRules = Static<typeof StartRulesSchema>;

/** Who may start sessions in the place `index` is opened from, and what to show once that is changed. */
function useStartRules(index: IndexHeld): {
	readonly rules: StartRules | undefined;
	readonly error: string | undefined;
	readonly setRules: (rules: StartRules) => void;
} {
	const { overlap, error } = useOverlap(index);
	const [rules, setRules] = useState<StartRules | undefined>(undefined);
	const read = index.can.read;

	useEffect(() => {
		let live = true;

		if (read !== undefined) {
			void overlap(async (ctx) => read.startRules({}, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setRules(result.value);
				}
			});
		}

		return () => {
			live = false;
		};
	}, [read, overlap]);

	return { rules, error, setRules };
}

/** The message box of someone who may not make a session: Roam's own, unless an Admin lets Participants start here. */
export function ParticipantStart({
	workspace,
	index,
	repos,
	model,
}: {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	readonly repos: readonly string[];
	/** The name of the model its sessions get, if there is one. */
	readonly model: string | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { rules, error } = useStartRules(index);
	const start = index.can.start?.startSession;
	const where = useMemo(() => ({ workspace }), [workspace]);

	if (rules === undefined) {
		return error === undefined ? <div className={styles["startLoading"]} /> : <ErrorLine text={error} />;
	}

	if (!rules.participants || start === undefined) {
		return <StartComposer place={workspace} />;
	}

	if (rules.sandbox === "") {
		return (
			<p className={styles["cantStart"]}>
				{t("noSandboxHere")} <strong>{t("sessionDefaults")}</strong>.
			</p>
		);
	}

	return (
		<TranscriptColumn>
			<div data-places-start={workspace}>
				<Composer
					draft={`start/${workspace}`}
					footer={
						<span className={styles["startsIn"]}>
							{model !== undefined && <span className={styles["onlyMachine"]}>{model}</span>}
							<span className={styles["onlyMachine"]} data-places-runs-on="">
								<span className={styles["quiet"]}>{t("runsOn")}</span> <strong>{rules.sandbox}</strong>{" "}
								<LockIcon />
								<span className={styles["whyOnly"]}>{t("onlyForParticipants")}</span>
							</span>
						</span>
					}
					send={async (parts, _how, context, handOver) => {
						const text = parts.filter((part) => typeof part === "string").join(" ");
						const { session } = await start({ repos: [...reposNamed(text, repos)] }, context);
						handOver?.(session);
						links.open({ kind: "workspace", workspace: session });
					}}
					where={where}
				/>
			</div>
		</TranscriptColumn>
	);
}

/** Whether Participants may start sessions in a place and the places in it. */
export function StartRulesSheet({
	index,
	name,
	profile,
	onClose,
}: {
	readonly index: IndexHeld;
	readonly name: string;
	readonly profile: boolean;
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(index);
	const { rules, error, setRules } = useStartRules(index);
	const change = index.can.start?.letParticipants;

	const turnTo = async (now: StartRules, participants: boolean): Promise<void> => {
		const result = await action.run(async (ctx) => change?.({ on: participants }, ctx));

		if (result.kind === "done") {
			setRules({ ...now, participants });
		}
	};

	const description = ({ above, from, sandbox }: StartRules): JSX.Element => {
		const where = above ? t("saidAbove", from) : t(profile ? "appliesInProfile" : "appliesInWorkstream", name);

		if (profile) {
			return (
				<>
					{t("theyStartThere")} {where}
				</>
			);
		}

		return sandbox === "" ? (
			<>
				{t("noSandboxYet")} <strong>{t("sessionDefaults")}</strong>. {where}
			</>
		) : (
			<>
				{t("theyStartIn")} <strong>{sandbox}</strong>
				{t("neverOnDevice")} {where}
			</>
		);
	};

	return (
		<SheetFrame title={t("whoStarts")} onClose={onClose}>
			{rules !== undefined && (
				<RowList>
					<SwitchRow
						checked={rules.participants}
						data={{ "data-places-participants": "" }}
						description={description(rules)}
						disabled={action.pending}
						label={t("participantsToo")}
						{...(rules.above || change === undefined
							? {}
							: { onChange: (on: boolean) => void turnTo(rules, on) })}
					/>
				</RowList>
			)}
			<p>{t("participantsCost")}</p>
			{(action.error ?? error) !== undefined && <ErrorLine text={action.error ?? error} />}
		</SheetFrame>
	);
}
