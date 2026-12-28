// The sheet that starts a session beside this one from a first message, which the person can change before it goes.
import { Button, Stack, TextArea } from "@earendil-works/elanor-react";
import { type Context, PI_WORKSPACE, type SessionId, sessionOf, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	SheetFrame,
	useAction,
	useHost,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import type { Written } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./side.module.css";

const INFO = ["info"] as const;
const NOTHING = [] as const;

/** Starts a session in the place of `session`, or on top of everything without one. Its first message is `first`: a text, or what writes one. */
export function StartSession(props: {
	readonly session: SessionId | undefined;
	readonly first: string | ((context: Context) => Promise<Written>);
	readonly onClose: () => void;
	readonly onStarted?: () => void;
}): ReactNode {
	const { session, first, onClose, onStarted } = props;
	const { t } = useMessages(messages);
	const [brief, setBrief] = useState(typeof first === "string" ? first : undefined);
	const [problem, setProblem] = useState<string>();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run: write } = useAction();
	const starting = useAction();
	const host = useHost();
	const links = useLinks();
	const own = useWorkspace(session, INFO);
	const inPlace = own.kind === "ready" ? own.held.data.info.parent : undefined;
	const parent = session === undefined ? PI_WORKSPACE : inPlace;
	const place = useWorkspace(parent ?? undefined, NOTHING);
	const make = place.kind === "ready" ? place.held.can.make : undefined;

	useEffect(() => {
		if (typeof first === "string") {
			return;
		}

		void write(first).then((written) => {
			if (written.kind !== "done") {
				setProblem(written.kind === "failed" ? written.error : undefined);
				setBrief("");
			} else if ("error" in written.value) {
				setProblem(written.value.error);
				setBrief("");
			} else {
				setBrief(written.value.text);
			}
		});
	}, [write, first]);

	const start = async () => {
		const made = await starting.run(async (context) => {
			if (make === undefined || brief === undefined) {
				throw new Error(t("cantStart"));
			}

			const input = { nameFromFirstMessage: true };
			const args = { kind: SessionWorkspace.name, name: t("sessionName"), input };
			const { workspace } = await make.makeWorkspace(args, context);

			await host.root(async (ctx) => {
				const chat = await ctx.get(AgentConversation, { session: sessionOf(workspace), conversation: ROOT_MAIN });
				await withTicks(chat, "send")?.submit({ parts: [brief], whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context);

			return workspace;
		});

		if (made.kind === "done") {
			onStarted?.();
			onClose();
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<SheetFrame onClose={onClose} title={t("startSession")}>
			<Stack align="stretch" gap="medium">
				<p className={styles["quiet"]}>{t("startSessionHint")}</p>
				<TextArea
					aria-label={t("brief")}
					data-side-brief={brief === undefined ? "writing" : "ready"}
					disabled={brief === undefined}
					onValueChange={setBrief}
					placeholder={brief === undefined ? t("writingBrief") : t("brief")}
					rows={10}
					value={brief ?? ""}
				/>
				<ErrorLine text={problem ?? starting.error} />
				<div className={styles["actions"]}>
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("cancel")}
					</Button>
					<Button
						data-side-go=""
						disabled={(brief ?? "").trim() === ""}
						hierarchy="primary"
						onClick={() => void start()}
						pending={starting.pending}
					>
						{t("start")}
					</Button>
				</div>
			</Stack>
		</SheetFrame>
	);
}
