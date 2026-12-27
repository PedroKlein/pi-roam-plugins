// What Run now asks for: the blanks that are said at each run.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { valuesProblem } from "./blanks.ts";
import { FillFields } from "./blanks-field.tsx";
import type { HeldRules } from "./routine-page.tsx";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

export function RunSheet({ held, onClose }: { readonly held: HeldRules; readonly onClose: () => void }): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const { blanks } = held.data.setup;
	const [asked, setAsked] = useState(blanks.filter(({ ask }) => ask));
	const others = blanks.filter(({ ask }) => !ask);
	const values = asked.map(({ key, value }) => ({ key, value }));
	const problem = valuesProblem(blanks, values);

	const run = async (): Promise<void> => {
		const started = await action.run(async (context) => held.can.run?.runNow({ values }, context));

		if (started.kind === "done") {
			onClose();
		}
	};

	return (
		<SheetFrame onClose={onClose} title={t("runNow")}>
			<div className={styles["form"]}>
				<FillFields blanks={asked} onChange={setAsked} />
				{others.length === 0 ? null : (
					<p className={styles["quiet"]}>
						{t("staysAs", others.map(({ label, value }) => `${label}: ${value || t("noValue")}`).join(", "))}
					</p>
				)}
				<ErrorLine text={action.error} />
				<div className={styles["actions"]}>
					<Button
						data-routine-run-with=""
						disabled={problem !== undefined}
						onClick={() => void run()}
						pending={action.pending}
					>
						{t("run")}
					</Button>
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("notNow")}
					</Button>
				</div>
			</div>
		</SheetFrame>
	);
}
