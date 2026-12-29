// The box that says what a pet should be like: it starts a session whose agent draws it.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, sessionOf, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHost, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type ReactNode, useState } from "react";
import { usePlaceHere } from "./around.ts";
import type { Pet } from "./pet.ts";
import styles from "./pets-page.module.css";
import { useWords } from "./words.ts";

const NOTHING = [] as const;

/** Without `pet` it asks for a new one, else for a change to it; `model` draws it where that is offered. */
export function HatchBox(props: {
	readonly pet?: Pet;
	readonly model?: ModelChoice | undefined;
	readonly close: () => void;
}): ReactNode {
	const { pet, model, close } = props;
	const t = useWords();
	const [text, setText] = useState("");
	const parent = usePlaceHere() ?? PI_WORKSPACE;
	const place = useWorkspace(parent, NOTHING);
	const offered = useSessionModels(model === undefined ? undefined : parent, "new");

	const isOffered =
		offered.kind === "ready" &&
		offered.rows.some(
			({ provider, models }) => provider === model?.provider && models.some((one) => one.model === model.model),
		);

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

			const input = { nameFromFirstMessage: true, ...(model !== undefined && isOffered ? { model } : {}) };
			const args = { kind: SessionWorkspace.name, name: t("hatching"), input };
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
			links.open({ kind: "workspace", workspace: made.value }, { kind: "app", app: CodingApp });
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
