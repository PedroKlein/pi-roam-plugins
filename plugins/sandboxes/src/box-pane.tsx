// A session's sandbox beside its chat: whether it runs, what only it has, and bringing that back. And the way there.
import { Button } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT, idOf, type SessionId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	CloseIcon,
	ErrorLine,
	type Held,
	plugin,
	useAction,
	useErrorText,
	useHost,
	useMessages,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import {
	type ComposerButtonProps,
	type SidePartProps,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { ChangesPaneToken } from "@earendil-works/pi-roam/v1/web/vcs";
import { type ReactNode, useEffect, useState } from "react";
import { Box, type Change, type Now, type PartNow, type Seen } from "../contract.ts";
import { messages } from "../messages.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { BoxIcon } from "./box-icon.tsx";
import { whenText } from "./runners-page.tsx";
import styles from "./sandboxes.module.css";

export const BoxPane = plugin(sandboxesPlugin.name).sidePart<undefined>("box");

const NOW = ["now", "parts"] as const;
const ACTIVITY = ["activity"] as const;
const BOXES = { kind: Box } as const;
const LETTERS = { added: "A", changed: "M", deleted: "D" } as const satisfies Record<Change["how"], string>;
/** What its button says beside the name, when it isn't simply there. */
const SHORT = { making: "gettingReady", failed: "notStarted", away: "awayShort" } as const;

type BoxHeld = Held<typeof Box.contract, typeof NOW>;

function useBox(session: SessionId): BoxHeld | undefined {
	const workspace = session as string as WorkspaceId;
	const list = useThings(workspace, BOXES);
	const row = list.kind === "ready" ? list.rows[0] : undefined;
	const hold = useThing(Box, workspace, row === undefined ? undefined : idOf(Box, row), NOW);

	return hold.kind === "ready" ? hold.held : undefined;
}

/** Below the message box of a session in a sandbox: opens the pane. */
export function BoxButton({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <InSession session={session} />;
}

function InSession({ session }: { readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const box = useBox(session);

	if (box === undefined || side === undefined) {
		return null;
	}

	const { now } = box.data;

	return (
		<Button
			data-open-sandbox=""
			hierarchy="tertiary"
			iconStart={<BoxIcon />}
			onClick={() => {
				side.open(BoxPane);
			}}
		>
			{now.name}
			{now.state in SHORT ? (
				<span className={styles["quiet"]}> {t(SHORT[now.state as keyof typeof SHORT])}</span>
			) : null}
		</Button>
	);
}

export function BoxTab({ session }: SidePartProps<undefined>): ReactNode {
	const { t } = useMessages(messages);
	const box = useBox(session);

	if (box === undefined) {
		return null;
	}

	const { now } = box.data;

	return (
		<div className={styles["pane"]} data-sandbox="">
			<header className={styles["head"]}>
				<BoxIcon />
				<div>
					<h2>{now.source === "" ? t("emptySandbox") : t("inSandbox", folderName(now.source))}</h2>
					<p className={styles["quiet"]}>
						{now.state === "away" ? t("waitingFor", now.making.runner) : t(now.state)}
					</p>
					<ErrorLine text={now.problem === "" ? undefined : now.problem} />
				</div>
			</header>
			{now.state === "away" ? <Away now={now} /> : null}
			{now.source === "" || ["making", "failed", "away"].includes(now.state) ? null : (
				<Work box={box} session={session} />
			)}
			{box.data.parts.length === 0 ? null : <Parts parts={box.data.parts} />}
			<Machine now={now} />
		</div>
	);
}

function Work({ box, session }: { readonly box: BoxHeld; readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const action = useAction(box);
	const { seen, error } = useSeen(box, session);
	const { now } = box.data;
	const bring = box.can.bring;
	const isNew = seen !== undefined && (seen.commits > 0 || seen.files.length > 0);

	const heading = (): string => {
		if (seen === undefined) {
			return error === undefined ? t("looking") : t("notSeen");
		}

		return isNew ? t("only", seen.commits, seen.files.length + seen.more) : t("nothingNew");
	};

	return (
		<section>
			<h3>{heading()}</h3>
			{seen === undefined ? null : <p className={styles["quiet"]}>{isNew ? t("onlyText") : t("nothingNewText")}</p>}
			{now.branch === "" ? null : (
				<p className={styles["brought"]} data-branch={now.branch}>
					<CheckIcon />
					<span>
						{t("broughtBack")} <code>{now.branch}</code>
					</span>
				</p>
			)}
			{isNew ? <Files seen={seen} /> : null}
			<ErrorLine text={error ?? action.error} />
			<div className={styles["actions"]}>
				{bring === undefined || !isNew ? null : (
					<Button
						data-bring-back=""
						onClick={() => void action.run(async (ctx) => bring.bringBack({}, ctx))}
						pending={action.pending}
					>
						{t("bringBack")}
					</Button>
				)}
				{side === undefined ? null : (
					<Button
						hierarchy="secondary"
						onClick={() => {
							side.open(ChangesPaneToken);
						}}
					>
						{t("seeChanges")}
					</Button>
				)}
			</div>
		</section>
	);
}

/** What only the box has, looked at again when the agent stops, the box starts or stops, or work was brought back. */
function useSeen(box: BoxHeld, session: SessionId): { readonly seen?: Seen; readonly error?: string } {
	const host = useHost();
	const errorText = useErrorText();
	const activity = useWorkspace(session as string as WorkspaceId, ACTIVITY);
	const summary = activity.kind === "ready" ? activity.held.data.activity.summary : null;
	const isWorking = ((summary as { readonly busy?: number } | null)?.busy ?? 0) > 0;
	const { branch, state } = box.data.now;
	const look = box.can.see?.look;
	const [found, setFound] = useState<{ readonly seen?: Seen; readonly error?: string }>({});

	// biome-ignore lint/correctness/useExhaustiveDependencies: what `look` answers changes with the last three.
	useEffect(() => {
		let isStale = false;

		const show = (next: typeof found): void => {
			if (!isStale) {
				setFound(next);
			}
		};

		if (look === undefined) {
			return;
		}

		host
			.root(async (ctx) => look({}, ctx), BACKGROUND_CONTEXT)
			.then(
				(seen) => {
					show({ seen });
				},
				(error: unknown) => {
					show({ error: errorText(error) });
				},
			);

		return () => {
			isStale = true;
		};
	}, [host, look, errorText, isWorking, branch, state]);

	return found;
}

function Files({ seen }: { readonly seen: Seen }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<ul className={styles["files"]}>
			{seen.files.map(({ how, path, added, removed }) => (
				<li data-file={path} key={path}>
					<abbr title={t(how)}>{LETTERS[how]}</abbr>
					<code title={path}>
						<bdi>{path}</bdi>
					</code>
					{added < 0 ? null : (
						<>
							<span className={styles["added"]}>+{added}</span>
							<span className={styles["removed"]}>−{removed}</span>
						</>
					)}
				</li>
			))}
			{seen.more === 0 ? null : <li className={styles["quiet"]}>{t("more", seen.more)}</li>}
		</ul>
	);
}

/** What other plugins put in. */
function Parts({ parts }: { readonly parts: readonly PartNow[] }): ReactNode {
	const { t } = useMessages(messages);

	const stateOf = ({ problem, workedAt }: PartNow): string => {
		if (problem === "") {
			return t("partWorks");
		}

		return workedAt === 0
			? t("partNeverWorked")
			: t("partFails", new Date(workedAt).toLocaleTimeString([], { timeStyle: "short" }));
	};

	return (
		<section>
			<h3>{t("fromPlugins")}</h3>
			<ul className={styles["parts"]}>
				{parts.map((part) => (
					<li data-failing={part.problem !== ""} data-part={part.name} key={part.name}>
						{part.problem === "" ? <CheckIcon /> : <CloseIcon />}
						<div>
							{part.name} <span className={styles["quiet"]}>{stateOf(part)}</span>
							<ErrorLine text={part.problem === "" ? undefined : part.problem} />
						</div>
					</li>
				))}
			</ul>
			<p className={styles["quiet"]}>{t("partsHint")}</p>
		</section>
	);
}

function Away({ now: { making, seenAt, backBy } }: { readonly now: Now }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["away"]} data-away="">
			<strong>{t("isAway", making.runner)}</strong>
			<p>{t("awayText", whenText(seenAt), whenText(backBy))}</p>
		</div>
	);
}

function Machine({ now: { making } }: { readonly now: Now }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<section>
			<h3>{t("machine")}</h3>
			<dl className={styles["facts"]}>
				<dt>{t("image")}</dt>
				<dd>{making.setup === "" ? making.image : t("imageSetUp", making.image)}</dd>
				<dt>{t("runsOn")}</dt>
				<dd>{making.runner === "" ? t("runsOnDocker") : making.runner}</dd>
				<dt>{t("limits")}</dt>
				<dd>{t("limitsValue", making.cpus, making.memoryGb)}</dd>
				<dt>{t("stopsLabel")}</dt>
				<dd>{t("stopsValue", making.stopMinutes)}</dd>
			</dl>
		</section>
	);
}

const folderName = (path: string): string => path.split("/").findLast((part) => part !== "") ?? path;
