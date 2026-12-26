// Where was I? For a person who comes back to a session after a while in which something happened there.
import { Button, IconButton } from "@earendil-works/elanor-react";
import { EpochMs, epochNow, NO_TIME, type SessionId, withTicks } from "@earendil-works/pi-roam/v1";
import { CloseIcon, plugin, useAction, useHost, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { Helper, type Recap } from "../contract.ts";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import styles from "./where.module.css";

const Seen = plugin(adhdPlugin.name).pageSlot("seen", { initial: NO_TIME, stored: { version: 1, schema: EpochMs } });

const HOUR_MS = 3_600_000;
const AWAY_MS = HOUR_MS;
const NOTE_MS = 30_000;
const SIGNS = ["pointerdown", "pointermove", "keydown", "wheel", "focus"] as const;

interface Return {
	readonly left: EpochMs;
	readonly back: EpochMs;
}

/** What to tell a person who came back; `undefined` while there is nothing. */
export interface Told {
	readonly recap: Recap;
	readonly awayMs: number;
	readonly close: () => void;
}

/** What the person missed in `session`, whose main chat was last active at `activeAt`, until its agent starts anew. */
export function useMissed(session: SessionId, activeAt: number | undefined, isRunning: boolean): Told | undefined {
	const returned = useReturn(session);
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run } = useAction();
	const [told, setTold] = useState<{ readonly recap: Recap; readonly of: Return }>();
	const [closed, setClosed] = useState<Return>();
	const missed = returned !== undefined && activeAt !== undefined && activeAt > returned.left ? returned : undefined;

	const [wasRunning, setWasRunning] = useState(isRunning);

	if (wasRunning !== isRunning) {
		setWasRunning(isRunning);

		if (isRunning) {
			setClosed(returned);
		}
	}

	useEffect(() => {
		if (missed === undefined) {
			return;
		}

		void run(async (context) =>
			host.root(async (ctx) => {
				const helper = withTicks(await ctx.get(Helper, { session }), "send");

				return (await helper?.recap({ left: missed.left }, ctx)) ?? null;
			}, context),
		).then((done) => {
			if (done.kind === "done" && done.value !== null) {
				setTold({ recap: done.value, of: missed });
			}
		});
	}, [missed, run, host, session]);

	return told === undefined || told.of !== returned || closed === told.of
		? undefined
		: {
				recap: told.recap,
				awayMs: returned.back - returned.left,
				close: () => {
					setClosed(returned);
				},
			};
}

/** The person's last return to `session` in this browser, after more than an hour without a sign of them there. */
function useReturn(session: SessionId): Return | undefined {
	const [seen, setSeen] = usePageSlot(Seen, session);
	const [returned, setReturned] = useState<Return>();

	const sign = useEffectEvent(() => {
		if (document.visibilityState !== "visible") {
			return;
		}

		const now = epochNow();

		if (seen !== NO_TIME && now - seen >= AWAY_MS) {
			setReturned({ left: seen, back: now });
		}

		if (now - seen >= NOTE_MS) {
			setSeen(now);
		}
	});

	useEffect(() => {
		const first = setTimeout(sign);

		for (const name of SIGNS) {
			window.addEventListener(name, sign, { passive: true });
		}

		document.addEventListener("visibilitychange", sign);

		return () => {
			clearTimeout(first);

			for (const name of SIGNS) {
				window.removeEventListener(name, sign);
			}

			document.removeEventListener("visibilitychange", sign);
		};
	}, []);

	return returned;
}

/** The card that tells it. */
export function WhereWasI(props: {
	readonly told: Told;
	readonly next: { readonly text: string; readonly take: () => void } | undefined;
}): ReactNode {
	const { told, next } = props;
	const { t, locale } = useMessages(messages);
	const { recap, awayMs, close } = told;

	return (
		<section aria-label={t("whereWasI")} className={styles["where"]} data-where="">
			<header>
				<b>{t("whereWasI")}</b>
				<small>{t("awayFor", timeOf(awayMs, locale))}</small>
				<IconButton aria-label={t("close")} density="compact" hierarchy="tertiary" onClick={close}>
					<CloseIcon />
				</IconButton>
			</header>
			<dl>
				<dt>{t("youWanted")}</dt>
				<dd>{recap.wanted}</dd>
				<dt>{t("sinceThen")}</dt>
				<dd>{recap.since}</dd>
				{recap.waits === null ? null : (
					<>
						<dt>{t("waitsForYou")}</dt>
						<dd>{recap.waits}</dd>
					</>
				)}
			</dl>
			<span className={styles["acts"]}>
				{recap.waits === null ? null : (
					<Button density="compact" hierarchy="tertiary" onClick={toLastAnswer}>
						{t("goToQuestion")}
					</Button>
				)}
				{next === undefined ? null : (
					<Button
						className={styles["next"]}
						data-where-next=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							next.take();
							close();
						}}
					>
						{t("nextOne", next.text)}
					</Button>
				)}
			</span>
		</section>
	);
}

function toLastAnswer(): void {
	const answers = document.querySelectorAll("[data-transcript-answer]:not([data-side-chat] *)");
	answers[answers.length - 1]?.scrollIntoView({ block: "center", behavior: "smooth" });
}

function timeOf(ms: number, locale: string | undefined): string {
	const hours = Math.floor(ms / HOUR_MS);
	const [count, unit] = hours < 24 ? [hours, "hour"] : [Math.floor(hours / 24), "day"];

	return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(count);
}
