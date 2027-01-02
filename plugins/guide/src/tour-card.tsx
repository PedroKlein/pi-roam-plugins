// The tour above the message box of a practice session: one thing at a time, with the control it is about ringed.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, type RefCallback, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { Shelf, type Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { useEnding } from "./ending.ts";
import styles from "./guide.module.css";
import { Ring } from "./ring.tsx";
import { useRun } from "./run-here.ts";
import { TOUR, type TourPlugin } from "./stops.ts";
import { useTouring } from "./touring.ts";

const PLUGINS_READ = ["plugins"] as const;

export function TourPart({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<InSession conversation={conversation} session={session} />
	);
}

type Where = Required<Pick<ComposerButtonProps["where"], "session" | "conversation">>;

function InSession({ session, conversation }: Where): ReactNode {
	const run = useRun(session);
	const main = useMainConversation(session);
	const isMain = main.kind === "ready" && main.main === conversation;

	return run?.tour.kind === "demo" && isMain ? <Tour session={session} step={run.step} /> : null;
}

function Tour({ session, step }: { readonly session: SessionId; readonly step: Step }): ReactNode {
	const shelf = useHeld(Shelf, {}, PLUGINS_READ);
	const { top, ref } = useTopOfDock();
	const on = shelf.kind === "ready" ? shelf.held.data.plugins.filter(({ state }) => state === "on") : [];
	const plugins = TOUR.filter((plugin) => on.some(({ id }) => id === plugin));

	return (
		<>
			<span hidden ref={ref} />
			{top === undefined || plugins.length === 0
				? null
				: createPortal(<Card plugins={plugins} session={session} step={step} />, top)}
		</>
	);
}

function Card(props: {
	readonly session: SessionId;
	readonly step: Step;
	readonly plugins: readonly TourPlugin[];
}): ReactNode {
	const { session, step, plugins } = props;
	const { t } = useMessages(messages);
	const ending = useEnding(session);
	const { stop, isFirst, isLast, next, back, jump, pending, error } = useTouring(session, step, plugins);
	const end = async () => ending.remove("more");

	if (stop === undefined) {
		return null;
	}

	const isWorking = step === "begin";

	return (
		<section aria-label={t("tour")} className={styles["tour"]} data-guide-stop={isWorking ? "begin" : stop.id}>
			<ol className={styles["chips"]}>
				{plugins.map((id) => (
					<li key={id}>
						<button
							aria-current={id === stop.plugin ? "step" : undefined}
							data-guide-jump={id}
							data-seen={plugins.indexOf(id) < plugins.indexOf(stop.plugin)}
							disabled={pending || isWorking}
							onClick={() => void jump(id)}
							type="button"
						>
							{t(`${id}Name`)}
						</button>
					</li>
				))}
			</ol>
			<div aria-live="polite">
				<h2>{isWorking ? t("workingTitle") : t(`${stop.id}Title`)}</h2>
				<p>{isWorking ? t("workingText") : t(`${stop.id}Text`)}</p>
			</div>
			<div className={styles["tourEnd"]}>
				{isFirst ? null : (
					<Button data-guide-back="" disabled={pending} hierarchy="tertiary" onClick={back}>
						{t("back")}
					</Button>
				)}
				{isLast ? null : (
					<Button
						data-guide-end=""
						hierarchy="tertiary"
						onClick={() => void end()}
						pending={ending.pending}
						title={t("endHint")}
					>
						{t("endTour")}
					</Button>
				)}
				<Button
					data-guide-next=""
					disabled={isWorking}
					hierarchy="primary"
					onClick={() => void (isLast ? end() : next())}
					pending={pending || (isLast && ending.pending)}
					title={isLast ? t("endHint") : undefined}
				>
					{isLast ? t("finish") : t("next")}
				</Button>
			</div>
			<ErrorLine text={error ?? ending.error} />
			{isWorking || pending ? null : <Ring points={stop.points} />}
		</section>
	);
}

/** An element of our own above everything in the dock around `ref`'s element: Pi has no place for a part there. */
function useTopOfDock(): { readonly top: Element | undefined; readonly ref: RefCallback<Element> } {
	const [top, setTop] = useState<Element>();

	const ref = useCallback((at: Element | null) => {
		const dock = at?.closest("[data-main-foot]");

		if (dock === null || dock === undefined) {
			return undefined;
		}

		const made = document.createElement("div");
		dock.prepend(made);
		setTop(made);

		return () => {
			made.remove();
			setTop(undefined);
		};
	}, []);

	return { top, ref };
}
