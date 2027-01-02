// The sheet that starts a session beside this one from a first message, which the person can change before it goes.
import { Button, Stack, TextArea } from "@earendil-works/elanor-react";
import { type Context, PI_WORKSPACE, type SessionId, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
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
import { useNewSession } from "./new-session.ts";
import styles from "./side.module.css";

const INFO = ["info"] as const;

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
	const inPlace = own.kind === "ready" ? (own.held.data.info.parent ?? undefined) : undefined;
	const make = useNewSession(session === undefined ? PI_WORKSPACE : inPlace);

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

	const start = async (text: string) => {
		const made = await starting.run(async (context) => {
			const fresh = await make(context);

			await host.root(async (ctx) => {
				const chat = await ctx.get(AgentConversation, { session: fresh, conversation: ROOT_MAIN });
				await withTicks(chat, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context);

			return fresh;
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
						disabled={brief === undefined || brief.trim() === ""}
						hierarchy="primary"
						onClick={() => void start(brief ?? "")}
						pending={starting.pending}
					>
						{t("start")}
					</Button>
				</div>
			</Stack>
		</SheetFrame>
	);
}
