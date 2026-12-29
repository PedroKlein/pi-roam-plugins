// The ways from a form to the details of its options: beside the chat, or in a sheet where nothing opens beside it (the
// Inbox, a phone).
import { Button } from "@earendil-works/elanor-react";
import {
	type RequestFormProps,
	SheetFrame,
	useMessages,
	useNarrowViewport,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import type { AskAnswer, AskInput } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";
import { Details } from "./details.tsx";
import { DetailsPane, movers, type Spot } from "./details-spot.ts";
import { fill, useFilling } from "./filling.ts";

const SHEET = "details";

export interface DetailsOpener {
	/** Opens the picture of option `label`; undefined when it has none. */
	readonly opens: (question: number, label: string) => (() => void) | undefined;
	/** Explains option `label`, or the question; undefined for a reader who can't see the conversation. */
	readonly explains: (question: number, label: string | undefined) => (() => void) | undefined;
	/** Moves details already open beside the chat to `question`: to the picture of `label`, or of its first option. */
	readonly follow: (question: number, label: string | undefined) => void;
	readonly isShown: (show: Spot["show"], question: number, label: string | undefined) => boolean;
	/** The sheet, for the form to draw. */
	readonly sheet: ReactNode;
}

type Props = Pick<RequestFormProps<AskInput, AskAnswer>, "request" | "input" | "session">;

export function useDetails({ request, input, session }: Props): DetailsOpener {
	const side = useSessionSide();
	const isNarrow = useNarrowViewport();
	const sheet = useSheet();
	const { beside } = useFilling(request);
	const [inSheet, setInSheet] = useState<Spot>();

	const optionsOf = (question: number) => input.questions[question]?.options ?? [];

	const picturedOf = (question: number, label: string | undefined): number | undefined => {
		const option = optionsOf(question).findIndex(
			(each) => each.picture !== undefined && (label === undefined || each.label === label),
		);

		return option === -1 ? undefined : option;
	};

	const explainedOf = (question: number, label: string | undefined): Spot["option"] =>
		label === undefined ? "all" : optionsOf(question).findIndex((each) => each.label === label);

	const open = (spot: Spot) => {
		if (side === undefined || isNarrow) {
			setInSheet(spot);
			sheet.open(SHEET);
		} else {
			side.open(DetailsPane, spot);
		}
	};

	return {
		opens: (question, label) => {
			const option = picturedOf(question, label);

			return option === undefined
				? undefined
				: () => {
						open({ request, show: "picture", question, option });
					};
		},
		explains: (question, label) =>
			session === undefined
				? undefined
				: () => {
						const option = explainedOf(question, label);
						fill(request, { explain: { question, option } });
						open({ request, show: "explain", question, option });
					},
		follow: (question, label) => {
			const isMoving = beside?.question !== question;

			if (beside === undefined || (beside.show === "explain" && !isMoving)) {
				return;
			}

			const option = picturedOf(question, label) ?? (isMoving ? picturedOf(question, undefined) : undefined);

			if (option !== undefined) {
				const isComparing = beside.show === "picture" && beside.option === "all";
				movers.get(request)?.({ request, show: "picture", question, option: isComparing ? "all" : option });
			} else if (isMoving) {
				movers.get(request)?.({ request, show: "explain", question, option: "all" });
			}
		},
		isShown: (show, question, label) =>
			beside?.show === show &&
			beside.question === question &&
			beside.option === (show === "picture" ? picturedOf(question, label) : explainedOf(question, label)),
		sheet:
			inSheet !== undefined && sheet.isOpen(SHEET) ? (
				<SheetFrame
					onClose={() => {
						sheet.close();
					}}
					title={input.questions[inSheet.question]?.prompt ?? ""}
				>
					<Details onSpot={setInSheet} session={session} spot={inSheet} />
				</SheetFrame>
			) : null,
	};
}

interface ButtonProps {
	readonly details: DetailsOpener;
	readonly question: number;
	readonly label: string;
}

export function DetailsButton({ details, question, label }: ButtonProps): ReactNode {
	const { t } = useMessages(messages);
	const open = details.opens(question, label);

	return open === undefined ? null : (
		<Button
			aria-label={t("detailsOf", label)}
			className={styles["detailsButton"]}
			data-ask-details={label}
			data-shown={details.isShown("picture", question, label)}
			density="compact"
			hierarchy="secondary"
			onClick={open}
		>
			{t("details")}
		</Button>
	);
}
