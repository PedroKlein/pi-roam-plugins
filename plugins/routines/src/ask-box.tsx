// The box that says what should happen, and when: it starts a session whose agent drafts the routine.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { sessionOf, uuidv7, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	PickRow,
	RowList,
	useAction,
	useHost,
	useLinks,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { PlaceHere } from "./places-here.ts";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

const NO_READ = [] as const;

export function AskBox({ places }: { readonly places: readonly PlaceHere[] }): ReactNode {
	const t = useWords();
	const [text, setText] = useState("");
	const [picked, setPicked] = useState<WorkspaceId>();
	const place = picked ?? places[0]?.place;
	const held = useWorkspace(place, NO_READ);
	const make = held.kind === "ready" ? held.held.can.make : undefined;
	const action = useAction();
	const host = useHost();
	const links = useLinks();

	if (place === undefined) {
		return null;
	}

	const start = async (): Promise<void> => {
		const made = await action.run(async (context) => {
			if (make === undefined) {
				throw new Error(t("notReady"));
			}

			const args = { kind: SessionWorkspace.name, name: t("newRoutine"), input: { nameFromFirstMessage: true } };
			const { workspace } = await make.makeWorkspace(args, context);

			await host.root(async (ctx) => {
				const chat = await ctx.get(AgentConversation, { session: sessionOf(workspace), conversation: ROOT_MAIN });
				const parts = [t("askPrefix", text.trim())];
				await withTicks(chat, "send")?.submit({ parts, whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context);

			return workspace;
		});

		if (made.kind === "done") {
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<div className={styles["askBox"]} data-routine-ask="">
			<TextArea
				aria-label={t("askLabel")}
				onValueChange={setText}
				placeholder={t("askLabel")}
				rows={2}
				value={text}
			/>
			<div className={styles["askFoot"]}>
				<div className={styles["askPlace"]}>
					<RowList>
						<PickRow
							label={t("inPlace")}
							onPick={setPicked}
							options={places.map((each) => ({ value: each.place, label: each.name }))}
							value={place}
						/>
					</RowList>
				</div>
				<span className={`${styles["quiet"] ?? ""} ${styles["grow"] ?? ""}`}>{t("askHint")}</span>
				<Button
					data-routine-draft-it=""
					disabled={text.trim() === "" || make === undefined}
					onClick={() => void start()}
					pending={action.pending}
				>
					{t("draftIt")}
				</Button>
			</div>
			<ErrorLine text={action.error} />
		</div>
	);
}
