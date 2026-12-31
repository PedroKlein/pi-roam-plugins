// Everywhere work can go, in a sheet: places with their repos, sessions to go on in, and a temporary one.
import {
	ChatBubbleIcon,
	ErrorLine,
	FolderIcon,
	SearchField,
	SheetFrame,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import type { Destination, Option } from "../contract.ts";
import { messages } from "../messages.ts";
import type { DeskHere } from "./desk-here.ts";
import { HourglassIcon } from "./icons.tsx";
import styles from "./page.module.css";
import { meansOf, nameOf } from "./words.ts";

/** Sessions shown before anything is searched for. */
const RECENT = 5;

const TEMPORARY: Option = { to: { kind: "temporary" }, name: "", path: "", reason: { kind: "chosen" } };

const ICONS = { place: FolderIcon, session: ChatBubbleIcon, temporary: HourglassIcon } as const;

interface PickerProps {
	readonly desk: DeskHere;
	readonly title: string;
	/** What can be picked. */
	readonly offers: readonly Destination["kind"][];
	readonly onPick: (option: Option) => void;
	readonly onClose: () => void;
}

export function Picker({ desk, title, offers, onPick, onClose }: PickerProps): ReactNode {
	const { t } = useMessages(messages);
	const [query, setQuery] = useState("");
	const [all, setAll] = useState<readonly Option[]>();
	const loading = useAction();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run } = loading;

	useEffect(() => {
		void run(async (context) => desk.act.places({}, context)).then((found) => {
			if (found.kind === "done") {
				setAll(found.value);
			}
		});
	}, [run, desk.act]);

	const offered = [...(all ?? []), TEMPORARY].filter(({ to }) => offers.includes(to.kind));
	const words = query.toLowerCase().split(/\s+/);

	const shown =
		query.trim() === ""
			? [
					...offered.filter(({ to }) => to.kind === "place" && to.repo === ""),
					...offered.filter(({ to }) => to.kind === "session").slice(0, RECENT),
					...offered.filter(({ to }) => to.kind === "temporary"),
				]
			: offered.filter((option) => {
					const name = `${option.path} ${nameOf(option, t)}`.toLowerCase();

					return words.every((word) => name.includes(word));
				});

	return (
		<SheetFrame onClose={onClose} title={title}>
			<div className={styles["picker"]} data-picker="">
				<SearchField onChange={setQuery} placeholder={t("search")} value={query} />
				<ErrorLine text={loading.error} />
				<ul>
					{all === undefined
						? null
						: shown.map((option) => {
								const Icon = ICONS[option.to.kind];

								return (
									<li key={JSON.stringify(option.to)}>
										<button
											onClick={() => {
												onPick(option);
											}}
											type="button"
										>
											<Icon />
											<span>
												<b>{nameOf(option, t)}</b>
												{option.path === "" ? null : <small>{option.path}</small>}
											</span>
											{offers.includes("temporary") ? <small>{meansOf(option, t)}</small> : null}
										</button>
									</li>
								);
							})}
				</ul>
				{all !== undefined && shown.length === 0 ? <p>{t("nothingFound")}</p> : null}
			</div>
		</SheetFrame>
	);
}
