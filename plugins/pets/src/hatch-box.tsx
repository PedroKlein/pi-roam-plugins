// The box that says what a pet should be like: it starts a session whose agent draws it.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHost, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { useSessions, useShown } from "./around.ts";
import type { Pet } from "./pet.ts";
import styles from "./pets-page.module.css";
import { useWords } from "./words.ts";

const NOTHING = [] as const;

/** Without `pet` it asks for a new one, else for a change to it. */
export function HatchBox({ pet, close }: { readonly pet?: Pet; readonly close: () => void }): ReactNode {
	const t = useWords();
	const [text, setText] = useState("");
	const shown = useShown();
	const parent = useSessions()?.find(({ row }) => row === shown)?.parent ?? (shown === "inbox" ? undefined : shown);
	const place = useWorkspace(parent ?? PI_WORKSPACE, NOTHING);
	const make = place.kind === "ready" ? place.held.can.make : undefined;
	const host = useHost();
	const links = useLinks();
	const starting = useAction();
	const label = pet === undefined ? t("describe") : t("change", pet.name);

	const start = async () => {
		const made = await starting.run(async (context) => {
			if (make === undefined) {
				throw new Error(t("cantStart"));
			}

			const args = { kind: SessionWorkspace.name, name: t("hatching"), input: { nameFromFirstMessage: true } };
			const { workspace } = await make.makeWorkspace(args, context);
			const first = pet === undefined ? t("drawMe", text.trim()) : t("changeMine", text.trim(), JSON.stringify(pet));

			await host.root(async (ctx) => {
				const chat = await ctx.get(AgentConversation, { session: sessionOf(workspace), conversation: ROOT_MAIN });
				await withTicks(chat, "send")?.submit({ parts: [first], whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context);

			return workspace;
		});

		if (made.kind === "done") {
			close();
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<form
			className={styles["hatch"]}
			onSubmit={(event) => {
				event.preventDefault();
				void start();
			}}
		>
			<TextArea
				aria-label={label}
				data-pet-describe=""
				maxLength={1000}
				onValueChange={setText}
				placeholder={label}
				rows={2}
				value={text}
			/>
			<div className={styles["acts"]}>
				<small className={styles["grow"]}>{t("describeHint")}</small>
				<Button data-pet-hatch="" disabled={text.trim() === ""} pending={starting.pending} type="submit">
					{t(pet === undefined ? "hatch" : "redraw")}
				</Button>
			</div>
			<ErrorLine text={starting.error} />
		</form>
	);
}
