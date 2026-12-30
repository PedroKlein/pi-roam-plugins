// Keeps the steps of a finished plan as a template.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import type { ReactNode } from "react";
import { type Step, type Template, Templates } from "../contract.ts";
import { SHIPPED } from "./shipped.ts";
import styles from "./templates.module.css";
import { TemplatesRoute } from "./templates-route.ts";
import { useWords } from "./words.ts";

interface SaveProps {
	readonly title: string;
	readonly steps: readonly Step[];
	/** The session to show the templates over; left out on their own page, which lists a saved one itself. */
	readonly session?: SessionId;
}

export function SaveTemplate({ title, steps, session }: SaveProps): ReactNode {
	const t = useWords();
	const hold = useHeld(Templates, {}, ["kept"]);
	const action = useAction();
	const href = useModalRouteHref();

	if (hold.kind !== "ready") {
		return null;
	}

	const { data, plain } = hold.held;
	const isKept = data.kept.some(({ template, mine }) => mine && template.title === title);

	// Its steps are a template's already.
	if ([...SHIPPED, ...data.kept].some(({ template }) => title.startsWith(`${template.title}: `))) {
		return null;
	}

	if (isKept && session === undefined) {
		return null;
	}

	return (
		<section className={styles["offer"]} data-plan-save="">
			<div className={styles["words"]}>
				<b>{title}</b>
				<span className={styles["quiet"]}>{t(isKept ? "savedTemplate" : "keepSteps")}</span>
				{action.error === undefined ? null : <ErrorLine text={action.error} />}
			</div>
			{isKept ? null : (
				<Button
					hierarchy="secondary"
					onClick={() => {
						void action.run(async (context) => plain.keep(templateOf(title, steps), context));
					}}
					pending={action.pending}
				>
					{t("saveTemplate")}
				</Button>
			)}
			{isKept && session !== undefined ? (
				<a className={styles["link"]} href={href(TemplatesRoute, [session])}>
					{t("seeTemplates")}
				</a>
			) : null}
		</section>
	);
}

/** The steps as they would be asked for again: what came out, who did them and what was skipped stay behind. */
function templateOf(title: string, steps: readonly Step[]): Template {
	const kept = steps.filter(({ status }) => status !== "skipped");
	const ids = new Set(kept.map(({ id }) => id));

	return {
		title,
		about: kept
			.map((step) => step.title)
			.join(", ")
			.slice(0, 300),
		steps: kept.map(({ id, title: what, detail, doneWhen, after, yours }) => ({
			id,
			title: what,
			...(detail === undefined ? {} : { detail }),
			...(doneWhen === undefined ? {} : { doneWhen }),
			after: after.filter((each) => ids.has(each)),
			...(yours ? { yours } : {}),
		})),
	};
}
