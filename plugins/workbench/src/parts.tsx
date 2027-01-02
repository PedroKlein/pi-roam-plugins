// Small parts that the sections, the cards and the page of all plugins share.
import { Button } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useFileLink } from "@earendil-works/pi-roam/v1/web/files";
import { type ReactNode, useEffect, useState } from "react";
import type { BenchId, Live, Run, What } from "../contract.ts";
import type { Acts, HeldBench } from "./acts.ts";
import { BadIcon, GoodIcon, NoneIcon, WarnIcon } from "./icons.tsx";
import { firstLine, type Tone } from "./standing.ts";
import { useWords, type Words } from "./words.ts";
import styles from "./workbench.module.css";

export interface SectionProps {
	readonly bench: BenchId;
	readonly held: HeldBench;
	readonly acts: Acts;
}

const ICONS = { good: GoodIcon, warn: WarnIcon, bad: BadIcon, none: NoneIcon };

export function Mark({ tone }: { readonly tone: Tone }): ReactNode {
	const t = useWords();
	const Icon = ICONS[tone];

	return (
		<span aria-label={t(tone)} className={styles["mark"]} data-tone={tone} role="img">
			<Icon />
		</span>
	);
}

export function Quiet({ children }: { readonly children: ReactNode }): ReactNode {
	return <span className={styles["quiet"]}>{children}</span>;
}

interface RowProps {
	readonly tone: Tone;
	readonly title: string;
	readonly about?: string;
	readonly end?: ReactNode;
}

export function Row({ tone, title, about = "", end }: RowProps): ReactNode {
	return (
		<li className={styles["row"]} data-workbench-row={tone}>
			<Mark tone={tone} />
			<div className={styles["words"]}>
				<b>{title}</b>
				{about === "" ? null : <Quiet>{about}</Quiet>}
			</div>
			{end}
		</li>
	);
}

interface BoxProps {
	readonly tone: Tone;
	readonly title: string;
	readonly children?: ReactNode;
	readonly end?: ReactNode;
}

export function Box({ tone, title, children, end }: BoxProps): ReactNode {
	return (
		<section className={styles["box"]} data-workbench-box={tone}>
			<Mark tone={tone} />
			<div className={styles["words"]}>
				<b>{title}</b>
				{children}
			</div>
			{end}
		</section>
	);
}

export function Foot({ says, children }: { readonly says: string; readonly children: ReactNode }): ReactNode {
	return (
		<footer className={styles["foot"]}>
			<Quiet>{says}</Quiet>
			<div className={styles["buttons"]}>{children}</div>
		</footer>
	);
}

interface PictureProps {
	readonly held: HeldBench;
	readonly shot: { readonly id: string; readonly width: number; readonly height: number };
	readonly alt: string;
}

/** A kept picture. Its place is there while it loads. */
export function Picture({ held, shot: { id, width, height }, alt }: PictureProps): ReactNode {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction();
	const [image, setImage] = useState("");
	const { read } = held.can;

	// biome-ignore lint/correctness/useExhaustiveDependencies: the bench's methods stay the same while the picture does
	useEffect(() => {
		void overlap(async (context) => read?.picture({ id }, context)).then((answer) => {
			setImage(answer.kind === "done" ? (answer.value ?? "") : "");
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps -- the bench's methods stay the same while the picture does
	}, [id, overlap]);

	return (
		<div className={styles["picture"]} style={{ aspectRatio: `${String(width)} / ${String(height)}` }}>
			{image === "" ? null : <img alt={alt} src={`data:image/webp;base64,${image}`} />}
		</div>
	);
}

/** A place in the plugin's code, which opens the file where the reader may. */
export function Place({
	folder,
	at,
	label,
}: {
	readonly folder: string;
	readonly at: string;
	readonly label?: string;
}): ReactNode {
	const [file = "", line] = at.split(":");
	const openFile = useFileLink(file.startsWith("/") ? file : `${folder}/${file}`);

	if (openFile === undefined) {
		return label === undefined ? <code className={styles["at"]}>{at}</code> : null;
	}

	return (
		<button
			className={label === undefined ? styles["at"] : styles["link"]}
			onClick={(event) => {
				openFile(line === undefined ? undefined : Number(line), event.currentTarget);
			}}
			type="button"
		>
			{label ?? at}
		</button>
	);
}

interface RunButtonProps {
	readonly acts: Acts;
	readonly live: Live;
	readonly run: Run;
	readonly children: string;
	readonly hierarchy?: "primary" | "secondary";
}

export function RunButton({ acts, live, run, children, hierarchy = "secondary" }: RunButtonProps): ReactNode {
	return acts.run === undefined ? null : (
		<Button
			data-workbench-run={run.what}
			disabled={live.doing !== undefined}
			hierarchy={hierarchy}
			onClick={() => acts.run?.(run)}
		>
			{children}
		</Button>
	);
}

/** What goes on now, or why the last run failed. */
export function Doing({
	acts,
	live: { doing, failed },
	what,
}: {
	readonly acts: Acts;
	readonly live: Live;
	readonly what: What;
}): ReactNode {
	const t = useWords();

	if (doing?.what === what) {
		return (
			<output className={styles["doing"]} data-workbench-doing={what}>
				<span className={styles["words"]}>{stepWords(doing.what, doing.step, t)}</span>
				{acts.run === undefined ? null : (
					<Button density="compact" hierarchy="tertiary" onClick={acts.stop}>
						{t("stop")}
					</Button>
				)}
			</output>
		);
	}

	return failed?.what !== what ? null : (
		<Box title={t("failedTitle")} tone="bad">
			<Quiet>{firstLine(failed.text)}</Quiet>
			{failed.text.trim().includes("\n") ? <Details text={failed.text} /> : null}
		</Box>
	);
}

export function Details({ text }: { readonly text: string }): ReactNode {
	const t = useWords();

	return (
		<details className={styles["details"]}>
			<summary>{t("details")}</summary>
			<pre className={styles["code"]}>{text}</pre>
		</details>
	);
}

const STEPS = {
	start: "stepStart",
	session: "stepSession",
	pictures: "stepPictures",
	viewer: "stepViewer",
	saving: "stepSaving",
	opening: "stepOpening",
	fresh: "stepFresh",
	update: "stepUpdate",
	tests: "stepTests",
	files: "stepFiles",
	install: "stepInstall",
} as const;

function stepWords(what: What, step: string, t: Words): string {
	if (step.includes("/")) {
		return t(what === "agents" ? "stepAsking" : "stepPlugins", step);
	}

	return t(step in STEPS ? STEPS[step as keyof typeof STEPS] : "stepStart");
}

interface EmptyProps extends Pick<SectionProps, "acts" | "held"> {
	readonly title: string;
	readonly about: string;
	readonly what: Exclude<What, "agents">;
}

/** A section before its first run. */
export function Empty({ title, about, what, acts, held: { data } }: EmptyProps): ReactNode {
	const t = useWords();

	return (
		<div className={styles["body"]}>
			<header className={styles["head"]}>
				<h2>{title}</h2>
				<Quiet>{about}</Quiet>
			</header>
			<Doing acts={acts} live={data.live} what={what} />
			{data.live.doing?.what === what ? null : (
				<div>
					<RunButton acts={acts} hierarchy="primary" live={data.live} run={{ what }}>
						{t("tryIt")}
					</RunButton>
				</div>
			)}
		</div>
	);
}
