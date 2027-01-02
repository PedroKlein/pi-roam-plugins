// The two cards that ask a person: a page to open in the Browser, and a search that no provider answers.
import { Button, Input, Text } from "@earendil-works/elanor-react";
import { checkValue, type SessionId } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	ErrorLine,
	type RequestFormProps,
	useAction,
	useLinks,
	useMessages,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type EntryRendererProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, type SubmitEvent, useState } from "react";
import {
	type Failed,
	type PageAnswer,
	type PageInput,
	SettledData,
	type StoppedAnswer,
	type StoppedInput,
	WebKind,
} from "../contract.ts";
import { messages } from "../messages.ts";
import { shortAddress, siteOf } from "./address.ts";
import { useHasBrowser, useOpenPage } from "./open-page.ts";
import { needsKey, PROVIDER_NAMES, type ProviderId } from "./providers.ts";
import { Line } from "./tool-cards.tsx";
import styles from "./web.module.css";

type PageProps = RequestFormProps<PageInput, PageAnswer>;
type StoppedProps = RequestFormProps<StoppedInput, StoppedAnswer>;

export function PageTitle({ input }: { readonly input: PageInput }): ReactNode {
	const { t } = useMessages(messages);

	return <span className={styles["title"]}>{t(input.why === "sign-in" ? "signInTitle" : "blockedTitle")}</span>;
}

export function PageForm(props: PageProps): ReactNode {
	const { t } = useMessages(messages);
	const { input, session, canAnswer, pending } = props;
	const hasBrowser = useHasBrowser();
	const side = useSessionSide();
	const { url, why, purpose } = input;
	const isSignIn = why === "sign-in";

	if (!canAnswer) {
		return null;
	}

	return (
		<div className={styles["ask"]} data-web-asks="page">
			<Text className={styles["muted"]}>
				{purpose === ""
					? t(isSignIn ? "signInText" : "blockedText", shortAddress(url))
					: t(isSignIn ? "signInFor" : "blockedFor", purpose, siteOf(url))}
			</Text>
			{hasBrowser && side === undefined ? <Text className={styles["quiet"]}>{t("openSession")}</Text> : null}
			{hasBrowser ? null : <Text className={styles["quiet"]}>{t("noBrowser")}</Text>}
			<div className={styles["choices"]}>
				{hasBrowser && side !== undefined && session !== undefined ? <OpenIt {...props} session={session} /> : null}
				<Button disabled={pending} hierarchy="tertiary" onClick={() => void props.answer({ choice: "without" })}>
					{t("goOnWithout")}
				</Button>
			</div>
		</div>
	);
}

function OpenIt({ session, ...request }: PageProps & { readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const { input, pending } = request;
	const page = useOpenPage(session, input.conversation);

	const open = async (): Promise<void> => {
		if (await page.open(input.url)) {
			await request.answer({ choice: "browser" });
		}
	};

	return (
		<>
			<Button disabled={!page.ready || pending} onClick={() => void open()} pending={page.pending}>
				{t("openInBrowser")}
			</Button>
			<ErrorLine text={page.error} />
		</>
	);
}

export function StoppedTitle(): ReactNode {
	const { t } = useMessages(messages);

	return <span className={styles["title"]}>{t("stoppedTitle")}</span>;
}

/** Why a provider didn't answer, as a message that takes its name. */
export const FAILED = {
	key: "refusedKey",
	limit: "overLimit",
	"no-json": "gaveNoJson",
	"no-answer": "gaveNoAnswer",
} as const satisfies Record<Failed["why"], string>;

export function StoppedForm({ input, canAnswer, pending, ...request }: StoppedProps): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useThing(WebKind, input.workspace, input.web as never, ["settings", "keys"]);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const [changing, setChanging] = useState(false);

	if (!canAnswer) {
		return null;
	}

	const { failed } = input;
	const refused = failed.find(({ why }) => why === "key")?.provider;
	const edit = held?.can.edit;

	const canSearch =
		failed.some(({ why }) => why !== "key") ||
		held?.data.settings.providers.some(
			({ use }) =>
				!failed.some(({ provider }) => provider === use) && (!needsKey(use) || held.data.keys.includes(use)),
		) === true;

	return (
		<div className={styles["ask"]} data-web-asks="stopped">
			<Text className={styles["muted"]}>
				{t(
					"stopped",
					failed.map(({ provider, why }) => t(FAILED[why], PROVIDER_NAMES[provider])),
				)}
			</Text>
			{changing && refused !== undefined && edit !== undefined ? (
				<KeyForm
					onCancel={() => {
						setChanging(false);
					}}
					provider={refused}
					save={async (key, ctx) => {
						await edit.setKey({ provider: refused, key }, ctx);
						const tried = await edit.tryProvider({ provider: refused }, ctx);

						if (tried.kind === "failed") {
							throw new Error(t(FAILED[tried.why === "no-key" ? "key" : tried.why], PROVIDER_NAMES[refused]));
						}
					}}
					onSaved={() => void request.answer({ choice: "again" })}
				/>
			) : (
				<div className={styles["choices"]}>
					{refused === undefined || edit === undefined ? null : (
						<Button
							disabled={pending}
							onClick={() => {
								setChanging(true);
							}}
						>
							{t("changeKey")}
						</Button>
					)}
					{canSearch ? (
						<Button
							disabled={pending}
							hierarchy="secondary"
							onClick={() => void request.answer({ choice: "again" })}
						>
							{t("searchAgain")}
						</Button>
					) : null}
					{edit === undefined ? null : (
						<Button
							hierarchy="secondary"
							onClick={() => {
								links.open(
									{ kind: "thing", workspace: input.workspace, thing: input.web },
									{ kind: "settings" },
								);
							}}
						>
							{t("addProvider")}
						</Button>
					)}
					<Button
						disabled={pending}
						hierarchy="tertiary"
						onClick={() => void request.answer({ choice: "without" })}
					>
						{t("goOnNoSearch")}
					</Button>
				</div>
			)}
		</div>
	);
}

type Run = Parameters<ReturnType<typeof useAction>["run"]>[0];

/** The field for a provider's key, which is never shown again. */
export function KeyForm({
	provider,
	save,
	onSaved,
	onCancel,
}: {
	readonly provider: ProviderId;
	readonly save: (key: string, ctx: Parameters<Run>[0]) => Promise<unknown>;
	readonly onSaved: () => void;
	readonly onCancel: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction();
	const [key, setKey] = useState("");

	const submit = async (event: SubmitEvent): Promise<void> => {
		event.preventDefault();

		if (key.trim() !== "" && (await action.run(async (ctx) => save(key, ctx))).kind === "done") {
			onSaved();
		}
	};

	return (
		<form className={styles["keyForm"]} onSubmit={(event) => void submit(event)}>
			<Input
				aria-label={t("newKey", PROVIDER_NAMES[provider])}
				autoComplete="off"
				autoFocus
				onValueChange={setKey}
				placeholder={t("newKey", PROVIDER_NAMES[provider])}
				type="password"
				value={key}
			/>
			<Button density="compact" disabled={key.trim() === ""} pending={action.pending} type="submit">
				{t("save")}
			</Button>
			<Button density="compact" hierarchy="tertiary" onClick={onCancel}>
				{t("cancel")}
			</Button>
			<ErrorLine text={action.error} />
		</form>
	);
}

const SETTLED = { browser: "settledBrowser", again: "settledAgain", without: "settledWithout" } as const;

/** How one of the cards ended. */
export function SettledCard({ entry }: EntryRendererProps<SettledData>): ReactNode {
	const { t } = useMessages(messages);

	// An entry's data is only typed by its kind, never checked.
	if (checkValue(SettledData, entry.data) !== undefined) {
		return null;
	}

	const { choice, url } = entry.data;

	return (
		<Line below={url === undefined ? undefined : shortAddress(url)} icon={<CheckIcon />}>
			{t(SETTLED[choice])}
		</Line>
	);
}
