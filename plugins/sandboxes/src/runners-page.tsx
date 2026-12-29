// The Runners settings: the computers whose Docker this Pi uses, and how one more joins.
import { Button, CodeSnippet, CopyButton } from "@earendil-works/elanor-react";
import {
	ComputerIcon,
	ConfirmPopover,
	ErrorLine,
	type ThingSettingsProps,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ReactNode, useState } from "react";
import type { RunnerNow, Runners } from "../contract.ts";
import { messages } from "../messages.ts";
import { sandboxesPlugin } from "../plugin.ts";
import styles from "./sandboxes.module.css";

export const RUNNERS_READ = ["runners", "here"] as const;

const LOOPBACK = /^(localhost|127\..*|\[::1\])$/u;

type Props = ThingSettingsProps<typeof Runners, typeof RUNNERS_READ>;

export function RunnersSettings({ held, readOnly }: Props): ReactNode {
	const { t } = useMessages(messages);
	const manage = readOnly ? undefined : held.can.manage;

	const lineOf = ({ isConnected, seenAt, docker, sandboxes }: RunnerNow): string => {
		const has = t("sandboxes", sandboxes);

		if (!isConnected) {
			return t("lastSeen", whenText(seenAt), has);
		}

		return docker === "" ? has : `${has}, Docker ${docker}`;
	};

	return (
		<div className={styles["settings"]} data-runners="">
			<p className={styles["quiet"]}>{t("runnersAbout")}</p>
			<ul className={styles["runners"]}>
				<Row line={t("sandboxes", held.data.here)} name={t("thisDevice")} state={undefined} />
				{held.data.runners.map((runner) => (
					<Row
						key={runner.name}
						line={lineOf(runner)}
						name={runner.name}
						remove={
							manage &&
							(async (ctx) => {
								await manage.remove({ name: runner.name }, ctx);
							})
						}
						state={runner.isConnected}
					/>
				))}
			</ul>
			{manage === undefined ? null : (
				<AddComputer invite={async (ctx) => (await manage.invite({}, ctx)).code} runners={held.data.runners} />
			)}
		</div>
	);
}

type Remove = ComponentProps<typeof ConfirmPopover>["onConfirm"];

function Row({
	name,
	line,
	state,
	remove,
}: {
	readonly name: string;
	readonly line: string;
	readonly state: boolean | undefined;
	readonly remove?: Remove | undefined;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<li data-connected={state} data-runner={name}>
			<ComputerIcon />
			<div>
				<strong>{name}</strong>
				<p className={styles["quiet"]}>{line}</p>
			</div>
			{state === undefined ? null : <span>{t(state ? "connected" : "away")}</span>}
			{remove === undefined ? null : (
				<ConfirmPopover
					act={t("remove")}
					data={{ "data-confirm": "remove" }}
					onConfirm={remove}
					text={t("removeText")}
					title={t("removeRunner", name)}
					trigger={
						<Button data-remove="" hierarchy="tertiary">
							{t("remove")}
						</Button>
					}
				/>
			)}
		</li>
	);
}

function AddComputer({
	runners,
	invite,
}: {
	readonly runners: readonly RunnerNow[];
	readonly invite: (ctx: Parameters<Remove>[0]) => Promise<string>;
}): ReactNode {
	const { t } = useMessages(messages);
	const inviting = useAction();
	const [invited, setInvited] = useState<{ readonly code: string; readonly before: readonly string[] }>();
	const { origin, hostname, protocol } = window.location;
	const connected = runners.filter(({ isConnected }) => isConnected).map(({ name }) => name);
	const joined = connected.find((name) => invited?.before.includes(name) === false);

	const commands = [
		`curl -fsSO ${origin}${sandboxesPlugin.route("runner.mjs")}`,
		`node runner.mjs ${origin} --code ${invited?.code ?? ""}`,
	].join("\n");

	return (
		<section className={styles["join"]}>
			<strong>{t("addComputer")}</strong>
			<p className={styles["quiet"]}>{t("addText")}</p>
			<p className={styles["quiet"]}>{t("addTrust")}</p>
			{LOOPBACK.test(hostname) ? <p>{t("onlyHere", origin)}</p> : null}
			{protocol === "http:" && !LOOPBACK.test(hostname) ? <p>{t("notEncrypted")}</p> : null}
			{invited === undefined ? null : (
				<div className={styles["commands"]} data-commands="">
					<CodeSnippet>{commands}</CodeSnippet>
					<CopyButton value={commands}>{t("copy")}</CopyButton>
				</div>
			)}
			{invited === undefined ? null : (
				<output className={styles["quiet"]}>{joined === undefined ? t("waiting") : t("joined", joined)}</output>
			)}
			<ErrorLine text={inviting.error} />
			<div className={styles["actions"]}>
				<Button
					data-invite=""
					hierarchy={invited === undefined ? "primary" : "secondary"}
					onClick={() =>
						void inviting.run(async (ctx) => {
							setInvited({ code: await invite(ctx), before: connected });
						})
					}
					pending={inviting.pending}
				>
					{t(invited === undefined ? "getCode" : "newCode")}
				</Button>
			</div>
		</section>
	);
}

/** Today's by the time alone; nothing for 0, which is no time. */
export function whenText(at: number): string {
	if (at === 0) {
		return "";
	}

	const date = new Date(at);
	const isToday = date.toDateString() === new Date().toDateString();

	return date.toLocaleString([], { ...(isToday ? {} : { dateStyle: "medium" }), timeStyle: "short" });
}
