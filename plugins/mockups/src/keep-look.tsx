// Keeps a mockup's look for every session of its project. An agent can't: it only takes part in what is above its
// session. So the person does, with one button.
import { Button } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useHost, useMessages, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { type SystemId, SystemKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { keptLook } from "./dress.ts";
import type { HeldMockup } from "./screen-frame.tsx";
import styles from "./system-page.module.css";

const INFO = ["info"] as const;

export function KeepLook({ held, session }: { readonly held: HeldMockup; readonly session: WorkspaceId }): ReactNode {
	const own = useWorkspace(session, INFO);
	const parent = own.kind === "ready" ? (own.held.data.info.parent ?? undefined) : undefined;

	return parent === undefined || parent === PI_WORKSPACE ? null : <KeepIn held={held} parent={parent} />;
}

function KeepIn({ held, parent }: { readonly held: HeldMockup; readonly parent: WorkspaceId }): ReactNode {
	const { t } = useMessages(messages);
	const host = useHost();
	const keeping = useAction();
	const place = useWorkspace(parent, INFO);
	const systems = useThings(parent, { kind: SystemKind });
	const { style } = held.data;
	const { edit } = held.can;

	if (style.look === null || place.kind !== "ready" || systems.kind !== "ready") {
		return null;
	}

	const { info } = place.held.data;
	const { make } = place.held.can;
	const { from, tuned } = style;
	const here = systems.rows.filter((row) => row.from === null);
	const isKept = from.kind === "system" && here.some(({ thing }) => thing === from.system);

	if (isKept && tuned.length === 0) {
		return <p className={styles["quiet"]}>{t("keptIn", info.name)}</p>;
	}

	if (edit === undefined || make === undefined) {
		return null;
	}

	const system = keptLook(style, style.look);
	const name = from.kind === "system" ? style.name : t("lookOf", info.name);
	const same = here.find((row) => row.name === name);

	const keep = async (): Promise<void> => {
		await keeping.run(async (context) => {
			const thing =
				same === undefined
					? (await make.makeThing({ kind: SystemKind.name, name, input: { system } }, context)).thing
					: same.thing;

			if (same !== undefined) {
				await host.root(async (ctx) => {
					const at = await ctx.get(SystemKind.contract, { workspace: parent, thing });
					const write = withTicks(at, "edit");

					if (write === undefined) {
						throw new Error(t("cantKeep", info.name));
					}

					await write.replace({ system }, ctx);
				}, context);
			}

			await edit.restyle({ from: { kind: "system", system: thing as SystemId } }, context);
		});
	};

	return (
		<div className={styles["keep"]}>
			<Button hierarchy="secondary" disabled={keeping.pending} onClick={() => void keep()}>
				{t(same === undefined ? "keepFor" : "changeFor", info.name)}
			</Button>
			<ErrorLine text={keeping.error} />
		</div>
	);
}
