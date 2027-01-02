import { Button } from "@earendil-works/elanor-react";
import { withTicks } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type ThingViewProps, useAction, useHost, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { BoardKind } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./deploys.module.css";

export function Board({ workspace, thing, held }: ThingViewProps<typeof BoardKind, readonly ["deploys"]>): ReactNode {
	const { t } = useMessages(messages);
	const host = useHost();
	const action = useAction();

	const approve = (app: string) => {
		void action.run(async (context) =>
			host.root(async (ctx) => {
				const board = withTicks(await ctx.get(BoardKind.contract, { workspace, thing }), "change");

				if (board === undefined) {
					throw new Error("Not allowed");
				}

				await board.approve({ app }, ctx);
			}, context),
		);
	};

	return (
		<div className={styles["board"]} data-deploys="">
			<h2>{t("deploys")}</h2>
			{held.data.deploys.map(({ app, waitsFor }) => (
				<div className={styles["row"]} key={app}>
					<div className={styles["words"]}>
						<b>{app}</b>
						<span>{waitsFor === undefined ? t("live") : t("waitsFor", waitsFor)}</span>
					</div>
					{waitsFor === undefined ? null : (
						<Button
							onClick={() => {
								approve(app);
							}}
						>
							{t("approve")}
						</Button>
					)}
				</div>
			))}
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</div>
	);
}
