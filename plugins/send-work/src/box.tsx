// The box for work: while a person writes, Pi finds the place, and asks when it isn't sure.
import { Button } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { ErrorLine, KeyboardArrowDownIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { type Found, type Option, TEXT_MAX } from "../contract.ts";
import { messages } from "../messages.ts";
import type { DeskHere } from "./desk-here.ts";
import { SendIcon } from "./icons.tsx";
import { useDictation } from "./mac-here.ts";
import { Mic } from "./mic.tsx";
import styles from "./page.module.css";
import { Picker } from "./picker.tsx";
import { nameOf, whyOf } from "./words.ts";

/** Every look for a place is a model request: only once the person stops writing, and wrote enough to tell. */
const PAUSE_MS = 1000;
const ENOUGH = 12;

const ANY = ["place", "session", "temporary"] as const;

interface BoxProps {
	readonly desk: DeskHere;
	readonly text: string;
	readonly onText: (text: string) => void;
}

export function Box({ desk, text, onText }: BoxProps): ReactNode {
	const { t } = useMessages(messages);
	const [picked, setPicked] = useState<Option>();
	const [isChoosing, setChoosing] = useState(false);
	const sending = useAction();

	const dictation = useDictation((words) => {
		onText(text === "" || /\s$/.test(text) ? `${text}${words.trimStart()}` : `${text} ${words.trimStart()}`);
	});

	const wanted = text.trim();
	const { found, isFinding } = useFound(desk, picked === undefined ? wanted : "");
	const [first] = found?.options ?? [];
	const to = picked ?? (found?.sure === true ? first : undefined);
	const isUnsure = to === undefined && found !== undefined;

	const send = async (where: Option | undefined) => {
		if (wanted === "" || sending.pending) {
			return;
		}

		const sent = await sending.run(async (context) =>
			desk.act.send({ id: uuidv7(), text: wanted, to: where?.to ?? null }, context),
		);

		if (sent.kind === "done") {
			onText("");
			setPicked(undefined);
		}
	};

	const pick = (option: Option) => {
		setPicked(option);
		setChoosing(false);
	};

	const temporary = () => {
		pick({ to: { kind: "temporary" }, name: "", path: "", reason: { kind: "chosen" } });
	};

	const choose = () => {
		setChoosing(true);
	};

	return (
		<div className={styles["box"]} data-box="">
			<div className={styles["field"]}>
				<textarea
					aria-label={t("what")}
					maxLength={TEXT_MAX}
					onChange={(event) => {
						onText(event.currentTarget.value);
					}}
					onKeyDown={(event) => {
						if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
							event.preventDefault();
							void send(to ?? first);
						}
					}}
					placeholder={t("what")}
					rows={1}
					value={text}
				/>
				{dictation === undefined ? null : <Mic dictation={dictation} />}
			</div>
			{isUnsure ? <Which found={found} onPick={(option) => void send(option)} /> : null}
			<ErrorLine text={sending.error} />
			<footer>
				{to === undefined ? (
					<>
						<Status isFinding={isFinding} isUnsure={isUnsure} />
						<Button hierarchy="tertiary" onClick={choose}>
							{isUnsure ? t("another") : t("chooseMyself")}
						</Button>
						<Button hierarchy="tertiary" onClick={temporary}>
							{isUnsure ? t("makeTemporary") : t("temporary")}
						</Button>
					</>
				) : (
					<>
						<button className={styles["place"]} data-place="" onClick={choose} type="button">
							<SendIcon />
							<b>{nameOf(to, t)}</b>
							<KeyboardArrowDownIcon />
						</button>
						<span className={styles["why"]}>{whyOf(to.reason, t)}</span>
					</>
				)}
				{wanted === "" || isUnsure ? null : (
					<Button data-send="" hierarchy="primary" onClick={() => void send(to)} pending={sending.pending}>
						{t("send")}
					</Button>
				)}
			</footer>
			{isChoosing ? (
				<Picker
					desk={desk}
					offers={ANY}
					onClose={() => {
						setChoosing(false);
					}}
					onPick={pick}
					title={t("where")}
				/>
			) : null}
		</div>
	);
}

function Status({ isFinding, isUnsure }: { readonly isFinding: boolean; readonly isUnsure: boolean }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<span className={styles["why"]}>
			{isUnsure ? null : <SendIcon />}
			{isUnsure ? t("nothingSent") : t(isFinding ? "finding" : "findsWhile")}
		</span>
	);
}

/** The question where a text belongs, with the places it could be. */
export function Which({
	found: { options, problem },
	onPick,
}: {
	readonly found: Pick<Found, "options" | "problem">;
	readonly onPick: (option: Option) => void;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["which"]} data-which="">
			<p>{options.length === 0 ? t("nowhere") : t("whichOne")}</p>
			<ErrorLine text={problem === "" ? undefined : problem} />
			<div>
				{options.map((option) => (
					<button
						key={JSON.stringify(option.to)}
						onClick={() => {
							onPick(option);
						}}
						type="button"
					>
						<b>{nameOf(option, t)}</b>
						<span>{whyOf(option.reason, t)}</span>
					</button>
				))}
			</div>
		</div>
	);
}

/** Where `text` belongs, looked up once the person pauses; what was found for another text no longer counts. */
function useFound(desk: DeskHere, text: string): { readonly found: Found | undefined; readonly isFinding: boolean } {
	const [known, setKnown] = useState<{ readonly text: string; readonly found: Found }>();
	const looking = useAction();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = looking;

	useEffect(() => {
		if (text.length < ENOUGH) {
			return undefined;
		}

		let current = true;

		const timer = setTimeout(() => {
			void overlap(async (context) => desk.act.find({ text }, context)).then((found) => {
				if (current && found.kind === "done") {
					setKnown({ text, found: found.value });
				}
			});
		}, PAUSE_MS);

		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [text, overlap, desk.act]);

	return { found: known?.text === text ? known.found : undefined, isFinding: looking.pending };
}
