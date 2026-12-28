// What a pet says: a question with its short answers, a run that ended, and how things are when nothing waits.
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import { Request, type RequestView, type SelectionRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { ErrorLine, useAction, useHost, useLinks } from "@earendil-works/pi-roam/v1/web";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useEffect, useEffectEvent, useRef } from "react";
import { AsleepUntil, type Owned, type Post } from "../contract.ts";
import { INBOX_SEGMENT, type PlaceHere } from "./around.ts";
import type { Pet } from "./pet.ts";
import styles from "./pets.module.css";
import { PetsModalRoute } from "./pets-route.ts";
import { type QuickAnswer, quickAnswers } from "./quick-answers.ts";
import { TRICKS, type Trick } from "./routine.ts";
import type { Ended } from "./runs.ts";
import { lineOf, useWords } from "./words.ts";

const FOLD_MS = 10_000;
const TOLD_MS = 12_000;
const LISTED = 5;
const HOUR_MS = 3_600_000;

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

export function StatusNote(props: {
	readonly owned: Owned;
	readonly places: readonly PlaceHere[];
	readonly working: readonly SelectionRow[];
	readonly isAsleep: boolean;
	/** Where it was told to be; none where there is no room for it. */
	readonly post: Post | undefined;
	readonly onPost: (change: Partial<Post>) => void;
	readonly onTrick: (trick: Trick) => void;
	readonly onClose: () => void;
}): ReactNode {
	const { owned, places, working, isAsleep, post, onPost, onTrick, onClose } = props;
	const t = useWords();
	const links = useLinks();
	const href = useModalRouteHref();
	const [, setAsleepUntil] = usePreference(AsleepUntil);
	const sleeping = useAction();
	const place = places.find((each) => each.place === owned.place)?.name;

	const sleep = (until: number) => {
		onClose();
		void sleeping.run(async (context) => setAsleepUntil(until, context));
	};

	const order = (label: "comeHere" | "goHome" | "stay" | "walkAbout" | Trick, obey: () => void) => (
		<Button
			density="compact"
			hierarchy="secondary"
			key={label}
			onClick={() => {
				onClose();
				obey();
			}}
		>
			{t(label)}
		</Button>
	);

	return (
		<div className={styles["note"]} data-pet-note="">
			<b>{owned.pet.name}</b>
			<small>{place === undefined ? owned.pet.about : t("looksAfter", place)}</small>
			{isAsleep ? <p>{t("asleep")}</p> : <p>{working.length === 0 ? t("quiet") : t("working", working.length)}</p>}
			{working.length === 0 ? null : (
				<ul className={styles["list"]}>
					{working.slice(0, LISTED).map(({ row, name }) => (
						<li key={row}>
							<a href={links.href({ kind: "workspace", workspace: row as WorkspaceId })} onClick={onClose}>
								{name}
							</a>
						</li>
					))}
				</ul>
			)}
			{isAsleep ? null : (
				<div className={styles["acts"]} data-pet-orders="">
					{post === undefined ? null : (
						<>
							{order(post.over ? "goHome" : "comeHere", () => {
								onPost({ over: !post.over });
							})}
							{order(post.stays ? "walkAbout" : "stay", () => {
								onPost({ stays: !post.stays });
							})}
						</>
					)}
					{TRICKS.map((trick) =>
						order(trick, () => {
							onTrick(trick);
						}),
					)}
				</div>
			)}
			<div className={styles["acts"]}>
				<Button
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						sleep(isAsleep ? 0 : Date.now() + HOUR_MS);
					}}
				>
					{t(isAsleep ? "wake" : "sleepHour")}
				</Button>
				<span className={styles["grow"]} />
				<ButtonLink density="compact" hierarchy="tertiary" href={href(PetsModalRoute)} onClick={onClose}>
					{t("pets")}
				</ButtonLink>
			</div>
			<ErrorLine text={sleeping.error} />
		</div>
	);
}
