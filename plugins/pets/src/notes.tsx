// What a pet says: a question with its short answers, and a run that ended.
import { Button } from "@earendil-works/elanor-react";
import { Request, type RequestView } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { ErrorLine, useAction, useHost, useLinks } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef } from "react";
import { INBOX_SEGMENT } from "./around.ts";
import type { Pet } from "./pet.ts";
import styles from "./pets.module.css";
import { type QuickAnswer, quickAnswers } from "./quick-answers.ts";
import type { Ended } from "./runs.ts";
import { lineOf, useWords } from "./words.ts";

const FOLD_MS = 10_000;
const TOLD_MS = 12_000;
const LISTED = 5;

export function Badge({ count }: { readonly count: number }): ReactNode {
	return (
		<span aria-hidden="true" className={styles["badge"]} data-pet-badge="">
			{count}
		</span>
	);
}

export function AskNote(props: {
	readonly pet: Pet;
	readonly asked: readonly RequestView[];
	/** Goes away by itself after a while, unless somebody is at it. */
	readonly folds: boolean;
	readonly onLater: () => void;
	readonly onClose: () => void;
}): ReactNode {
	const { pet, asked, folds, onLater, onClose } = props;
	const t = useWords();
	const links = useLinks();
	const host = useHost();
	const answering = useAction();
	const note = useRef<HTMLDivElement>(null);
	const close = useEffectEvent(onClose);
	const [only, more] = asked;

	useEffect(() => {
		if (!folds) {
			return undefined;
		}

		const timer = setInterval(() => {
			if (!document.hidden && note.current?.matches(":hover, :focus-within") !== true) {
				close();
			}
		}, FOLD_MS);

		return () => {
			clearInterval(timer);
		};
	}, [folds]);

	if (only === undefined) {
		return null;
	}

	const openOne = ({ workspace, request }: RequestView) => {
		onClose();
		links.open({ kind: "workspace", workspace }, { kind: "app", app: CodingApp, piece: [INBOX_SEGMENT, request] });
	};

	const later = (
		<Button density="compact" hierarchy="tertiary" onClick={onLater}>
			{t("later")}
		</Button>
	);

	if (more !== undefined) {
		return (
			<div className={styles["note"]} data-pet-note="" ref={note}>
				<b>{t("waiting", asked.length)}</b>
				<ul className={styles["list"]}>
					{asked.slice(0, LISTED).map((one) => (
						<li key={one.request}>
							<button
								onClick={() => {
									openOne(one);
								}}
								type="button"
							>
								<small>{one.place}</small>
								<span>{one.description}</span>
							</button>
						</li>
					))}
				</ul>
				<div className={styles["acts"]}>
					{asked.length > LISTED ? <small>{t("more", asked.length - LISTED)}</small> : null}
					<span className={styles["grow"]} />
					{later}
				</div>
			</div>
		);
	}

	const answer = async ({ answer: value }: QuickAnswer) =>
		answering.run(async (context) =>
			host.root(async (ctx) => {
				const open = await ctx.get(Request, { request: only.request });

				if (open.answer === undefined) {
					throw new Error(t("cantAnswer"));
				}

				await open.answer({ answer: value }, ctx);
			}, context),
		);

	return (
		<div className={styles["note"]} data-pet-note="" ref={note}>
			<small>{lineOf(pet, "ask", only.request)}</small>
			<p>{only.description}</p>
			<small>{only.place}</small>
			<div className={styles["acts"]}>
				{(only.canAnswer ? quickAnswers(only.type, only.input) : []).map((quick) => (
					<Button
						density="compact"
						hierarchy="secondary"
						key={quick.label}
						onClick={() => void answer(quick)}
						pending={answering.pending}
					>
						{quick.label}
					</Button>
				))}
				<span className={styles["grow"]} />
				{later}
				<Button
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						openOne(only);
					}}
				>
					{t("open")}
				</Button>
			</div>
			<ErrorLine text={answering.error} />
		</div>
	);
}

/** Goes away by itself, but not before somebody could see it. */
export function ToldNote(props: {
	readonly pet: Pet;
	readonly ended: Ended;
	readonly onDone: (ended: Ended) => void;
}): ReactNode {
	const { pet, ended, onDone } = props;
	const t = useWords();
	const links = useLinks();
	const { session, name, minutes, failed } = ended;

	useEffect(() => {
		let timer: ReturnType<typeof setTimeout>;

		const wait = () => {
			clearTimeout(timer);

			if (!document.hidden) {
				timer = setTimeout(onDone, TOLD_MS, ended);
			}
		};

		wait();
		document.addEventListener("visibilitychange", wait);

		return () => {
			clearTimeout(timer);
			document.removeEventListener("visibilitychange", wait);
		};
	}, [ended, onDone]);

	return (
		<button
			className={`${styles["note"] ?? ""} ${styles["pressed"] ?? ""}`}
			data-pet-note=""
			onClick={() => {
				onDone(ended);
				links.open({ kind: "workspace", workspace: session });
			}}
			type="button"
		>
			<small>{lineOf(pet, failed === undefined ? "done" : "failed", session)}</small>
			<b>{name}</b>
			<span>{failed === undefined ? t("finishedAfter", minutes) : t("stopped", failed.replaceAll("_", " "))}</span>
		</button>
	);
}
