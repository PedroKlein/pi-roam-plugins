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
import { useFilling } from "./filling.ts";

const SHEET = "details";

export interface DetailsOpener {
	/** Opens the details of option `label`; undefined when it has none. */
	readonly opens: (question: number, label: string) => (() => void) | undefined;
	/** Moves details already open beside the chat to option `label`, or to the question's first. */
	readonly follow: (question: number, label: string | undefined) => void;
	readonly isShown: (question: number, label: string) => boolean;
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

	const optionOf = (question: number, label: string | undefined): number | undefined => {
		const { options = [] } = input.questions[question] ?? {};

		const option = options.findIndex(
			(each) => each.picture !== undefined && (label === undefined || each.label === label),
		);

		return option === -1 ? undefined : option;
	};

	return {
		opens: (question, label) => {
			const option = optionOf(question, label);

			return option === undefined
				? undefined
				: () => {
						const spot = { request, question, option };

						if (side === undefined || isNarrow) {
							setInSheet(spot);
							sheet.open(SHEET);
						} else {
							side.open(DetailsPane, spot);
						}
					};
		},
		follow: (question, label) => {
			const option = optionOf(question, label);

			if (beside !== undefined && option !== undefined) {
				movers.get(request)?.({ request, question, option: beside.option === "all" ? "all" : option });
			}
		},
		isShown: (question, label) => beside?.question === question && beside.option === optionOf(question, label),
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
			data-shown={details.isShown(question, label)}
			density="compact"
			hierarchy="secondary"
			onClick={open}
		>
			{t("details")}
		</Button>
	);
}
