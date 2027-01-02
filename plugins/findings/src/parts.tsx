// Small parts that the pane, the card and the repo's page share.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useLinks } from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Finding, Review, ReviewId } from "../contract.ts";
import styles from "./findings.module.css";
import { useWords } from "./words.ts";

export function Lines({ lines, strong = false }: { readonly lines: number; readonly strong?: boolean }): ReactNode {
	const t = useWords();

	return (
		<span className={styles["lines"]} data-strong={strong}>
			{t("lines", lines)}
		</span>
	);
}

export function Quiet({ children }: { readonly children: ReactNode }): ReactNode {
	return <span className={styles["quiet"]}>{children}</span>;
}

interface SectionProps {
	readonly title: string;
	readonly end?: ReactNode;
	readonly children: ReactNode;
}

export function Section({ title, end, children }: SectionProps): ReactNode {
	return (
		<section className={styles["section"]}>
			<div className={styles["sectionHead"]}>
				<h3>{title}</h3>
				{end}
			</div>
			{children}
		</section>
	);
}

interface PickProps {
	readonly finding: Finding;
	readonly mode: Review["mode"];
	/** Undefined while nobody chose. */
	readonly fixes: boolean | undefined;
	/** Undefined for a reader who may not choose. */
	readonly choose: ((fix: boolean) => void) | undefined;
}

export function Pick({ finding, mode, fixes, choose }: PickProps): ReactNode {
	const t = useWords();
	const options = mode === "cut" ? (["remove", "keep"] as const) : (["fix", "leave"] as const);

	return (
		<fieldset aria-label={t("choiceFor", finding.title)} className={styles["pick"]} disabled={choose === undefined}>
			{options.map((option, index) => {
				const isFix = index === 0;

				return (
					<button
						aria-pressed={fixes === isFix}
						data-findings-pick={isFix ? "fix" : "leave"}
						key={option}
						onClick={() => {
							// Pressed again it would forget the larger fix or the reason chosen for it.
							if (fixes !== isFix) {
								choose?.(isFix);
							}
						}}
						type="button"
					>
						{t(option)}
					</button>
				);
			})}
		</fieldset>
	);
}

export function useOpenReview(session: SessionId, review: ReviewId): () => void {
	const side = useSessionSide();
	const links = useLinks();

	return () => {
		if (side === undefined) {
			links.open({ kind: "thing", workspace: session, thing: review });
		} else {
			side.open(review);
		}
	};
}
