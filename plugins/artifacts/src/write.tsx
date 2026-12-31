// The box a comment, a reply or an answer is written in. Typing @ offers those one can ask, and Pi.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { messages } from "../messages.ts";
import type { Author } from "../share/contract.ts";
import { useEscape } from "../share/escape.ts";
import type { People, Who } from "../share/web.tsx";
import styles from "./comments.module.css";
import { Face } from "./people.tsx";
import { mentionedIn } from "./standing.tsx";

export interface Written {
	readonly text: string;
	readonly asks: readonly Who[];
	/** Whether Pi is to answer it at once. */
	readonly toPi: boolean;
}

interface Choice {
	readonly name: string;
	readonly note: string;
	readonly face: Author;
	readonly who?: Who;
}

const MOST_ASKED = 10;

export function Write({
	label,
	placeholder,
	action,
	hint,
	isPending,
	people,
	isPiHere,
	now,
	written = "",
	onWritten,
	onCancel,
}: {
	readonly label: string;
	readonly placeholder: string;
	readonly action: string;
	/** What becomes of it while it mentions nobody. */
	readonly hint: string | undefined;
	readonly isPending: boolean;
	readonly people: People;
	readonly isPiHere: boolean;
	/** Comes first, and Enter does it: it goes to Pi at once, and says `otherwise` when nothing was written. */
	readonly now?: { readonly action: string; readonly otherwise: string } | undefined;
	/** What it says already, to change it. */
	readonly written?: string;
	/** Whether it was taken: the box is emptied then. */
	readonly onWritten: (written: Written) => Promise<boolean>;
	readonly onCancel: (() => void) | undefined;
}): ReactNode {
	const { t } = useMessages(messages);
	const field = useRef<HTMLTextAreaElement>(null);
	const list = useId();
	const [text, setText] = useState(written);
	const [caret, setCaret] = useState(0);
	const [active, setActive] = useState(0);
	const [dismissed, setDismissed] = useState<number>();
	const [chosen, setChosen] = useState<readonly Who[]>([]);
	const moveTo = useRef<number | undefined>(written.length);
	const pi = t("pi");

	useLayoutEffect(() => {
		if (moveTo.current !== undefined) {
			field.current?.setSelectionRange(moveTo.current, moveTo.current);
			moveTo.current = undefined;
		}
	});

	const choices: readonly Choice[] = [
		...people.others.map((who) => {
			const here = people.here.find(({ by }) => by.key === `person:${who.person}`)?.by;

			return {
				name: who.name,
				note: t(here === undefined ? "inInbox" : "hereNow"),
				face: here ?? { key: `person:${who.person}`, name: who.name, agent: false },
				who,
			};
		}),
		...(isPiHere ? [{ name: pi, note: t("answersNow"), face: { key: "pi", name: pi, agent: true } }] : []),
	];

	const typed = /(?:^|\s)@([^@\n]{0,40})$/u.exec(text.slice(0, caret))?.[1];
	const start = caret - (typed?.length ?? 0) - 1;

	const offered =
		typed === undefined || dismissed === start
			? []
			: choices.filter(({ name }) => name.toLowerCase().startsWith(typed.toLowerCase()));

	const at = Math.min(active, offered.length - 1);

	const choose = ({ name, who }: Choice): void => {
		const before = `${text.slice(0, start)}@${name} `;
		setText(before + text.slice(caret).trimStart());
		setCaret(before.length);
		moveTo.current = before.length;
		setChosen([...chosen, ...(who === undefined ? [] : [who])]);
		setActive(0);
		field.current?.focus();
	};

	const names = mentionedIn(
		text,
		choices.map(({ name }) => name),
	);

	// Two people may have one name: the one picked from the list is meant.
	const asks = people.others
		.filter(({ name }) => names.includes(name))
		.filter(({ person, name }) => {
			const picked = chosen.findLast((each) => each.name === name);

			return picked === undefined || picked.person === person;
		})
		.slice(0, MOST_ASKED);

	const toPi = isPiHere && names.includes(pi);
	const words = text.trim();

	const send = async (isNow = now !== undefined): Promise<void> => {
		const said = words === "" && isNow ? (now?.otherwise ?? "") : words;

		if (said !== "" && !isPending && (await onWritten({ text: said, asks, toPi: toPi || isNow }))) {
			setText("");
			setChosen([]);
		}
	};

	const onKeyDown = (event: KeyboardEvent): void => {
		if (event.nativeEvent.isComposing) {
			return;
		}

		const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		const choice = offered[at];

		if (choice !== undefined && by !== undefined) {
			event.preventDefault();
			setActive((at + by + offered.length) % offered.length);
		} else if (choice !== undefined && (event.key === "Enter" || event.key === "Tab")) {
			event.preventDefault();
			choose(choice);
		} else if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			void send();
		}
	};

	return (
		<>
			<TextArea
				aria-activedescendant={offered.length === 0 ? undefined : `${list}-${String(at)}`}
				aria-controls={offered.length === 0 ? undefined : list}
				aria-label={label}
				autoFocus
				maxLength={4000}
				onKeyDown={onKeyDown}
				onSelect={(event) => {
					setCaret(event.currentTarget.selectionStart);
				}}
				onValueChange={(next) => {
					setText(next);
					setCaret(field.current?.selectionStart ?? next.length);
					setActive(0);
				}}
				placeholder={placeholder}
				ref={field}
				rows={2}
				value={text}
			/>
			{offered.length === 0 ? null : (
				<Choices
					active={at}
					choices={offered}
					id={list}
					onChoose={choose}
					onDismiss={() => {
						setDismissed(start);
					}}
					people={people}
				/>
			)}
			<Hint asks={asks} hint={hint} toPi={toPi} />
			<div className={styles["acts"]} data-end="">
				{onCancel === undefined ? null : (
					<Button hierarchy="secondary" onClick={onCancel}>
						{t("cancel")}
					</Button>
				)}
				<Button
					disabled={words === ""}
					hierarchy={now === undefined ? "primary" : "secondary"}
					onClick={() => void send(false)}
					pending={isPending}
				>
					{action}
				</Button>
				{now === undefined ? null : (
					<Button hierarchy="primary" onClick={() => void send(true)} pending={isPending}>
						{now.action}
					</Button>
				)}
			</div>
		</>
	);
}

function Hint({
	asks,
	toPi,
	hint,
}: {
	readonly asks: readonly Who[];
	readonly toPi: boolean;
	readonly hint: string | undefined;
}): ReactNode {
	const { t } = useMessages(messages);
	const last = asks.at(-1)?.name;

	if (last === undefined) {
		const said = toPi ? t("piNow") : hint;

		return said === undefined ? null : <small>{said}</small>;
	}

	const names =
		asks.length === 1
			? last
			: t(
					"listed",
					asks.slice(0, -1).map(({ name }) => name),
					last,
				);

	return <small>{t(toPi ? "theyAndPi" : "theyGet", names)}</small>;
}

function Choices({
	id,
	choices,
	active,
	people,
	onChoose,
	onDismiss,
}: {
	readonly id: string;
	readonly choices: readonly Choice[];
	readonly active: number;
	readonly people: People;
	readonly onChoose: (choice: Choice) => void;
	readonly onDismiss: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	useEscape(onDismiss);

	return (
		<div aria-label={t("whoFor")} className={styles["choices"]} data-scrolls="" id={id} role="listbox">
			{choices.map((choice, at) => (
				<button
					aria-selected={at === active}
					id={`${id}-${String(at)}`}
					key={choice.face.key}
					onClick={() => {
						onChoose(choice);
					}}
					onPointerDown={(event) => {
						event.preventDefault();
					}}
					role="option"
					tabIndex={-1}
					type="button"
				>
					<Face people={people} who={choice.face} />
					<span>
						{choice.name}
						<small>{choice.note}</small>
					</span>
				</button>
			))}
		</div>
	);
}
