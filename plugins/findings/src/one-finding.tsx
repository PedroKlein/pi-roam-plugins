// One finding whole: who hits it, how it was seen, and how far to go with a fix.
import { Button, Input } from "@earendil-works/elanor-react";
import { useFileLink } from "@earendil-works/pi-roam/v1/web/files";
import { type ReactNode, useId, useState } from "react";
import type { Choice, Finding } from "../contract.ts";
import styles from "./findings.module.css";
import { Lines, Quiet, Say, Section } from "./parts.tsx";
import { choiceOf, commentOf, open, wayOf, waysOf, wordsFor } from "./review.ts";
import type { PaneProps } from "./row.tsx";
import { useWords } from "./words.ts";

interface OneProps extends PaneProps {
	readonly finding: Finding;
	readonly openOne: (id: string | undefined) => void;
}

export function OneFinding({ held, acts, finding, openOne }: OneProps): ReactNode {
	const t = useWords();
	const { review, memory } = held.data;
	const { id, title, who, breaks, file, line, proof, settled, outcome, fixes, comment } = finding;
	const decide = settled === undefined ? held.can.decide : undefined;
	const isCut = review.mode === "cut";
	const choice = choiceOf(review, finding, memory.rules);
	const way = choice === undefined ? undefined : wayOf(choice);
	const ways = waysOf(review, finding);
	const said = commentOf(review, comment);
	const waiting = open(review);
	const next = waiting[(waiting.findIndex((each) => each.id === id) + 1) % waiting.length];

	const choose = (chosen: Choice) => {
		if (decide !== undefined) {
			acts.choose(decide, id, chosen);
		}
	};

	return (
		<>
			<div className={styles["body"]} data-findings-one={id}>
				<button
					className={styles["link"]}
					data-findings-back=""
					onClick={() => {
						openOne(undefined);
					}}
					type="button"
				>
					{t("allFindings", review.findings.length)}
				</button>
				<h2>{title}</h2>
				<dl className={styles["facts"]}>
					{said === undefined ? null : <Fact name={said.by}>{said.text}</Fact>}
					{isCut ? null : <Fact name={t("whoHits")}>{who ?? t("nobody")}</Fact>}
					<Fact name={t(isCut ? "why" : "breaks")}>{breaks}</Fact>
					{file === undefined ? null : (
						<Fact name={t("where")}>
							<Place file={file} line={line} />
						</Fact>
					)}
					{outcome?.note === undefined ? null : <Fact name={t("fixed")}>{outcome.note}</Fact>}
				</dl>
				{isCut && proof === undefined ? null : (
					<Section title={t(proof === undefined ? "notSeen" : "seen")}>
						{proof === undefined ? (
							<Quiet>{t("onlyRead")}</Quiet>
						) : (
							<pre className={styles["proof"]}>{proof}</pre>
						)}
					</Section>
				)}
				<Section title={t("howFar")}>
					<div aria-label={t("howFar")} className={styles["options"]} role="radiogroup">
						{(ways.includes("fix") ? fixes : []).map((fix, number) => (
							<Option
								about={fix.about}
								disabled={decide === undefined}
								key={fix.title}
								lines={fix.lines}
								name={String(number)}
								pick={() => {
									choose({ fix: number });
								}}
								picked={choice?.fix === number}
								title={fix.title}
							/>
						))}
						{ways.includes("say") ? (
							<Option
								about={undefined}
								disabled={decide === undefined}
								lines={undefined}
								name="say"
								pick={() => {
									if (way !== "say") {
										choose({ say: wordsFor(review, finding) });
									}
								}}
								picked={way === "say"}
								title={t(review.pull?.mine === true ? "reply" : "comment")}
							/>
						) : null}
						<Option
							about={finding.leave ?? t("leaveAbout")}
							disabled={decide === undefined}
							lines={undefined}
							name="leave"
							pick={() => {
								choose({});
							}}
							picked={way === "leave"}
							title={t(isCut ? "keepIt" : "leaveIt")}
						/>
					</div>
					{decide !== undefined && way === "say" ? (
						<Say
							finding={finding}
							review={review}
							save={(say) => {
								choose({ say });
							}}
							words={finding.choice?.say ?? wordsFor(review, finding)}
						/>
					) : null}
					{decide !== undefined && choice !== undefined && way === "leave" ? (
						<Reason
							save={(why) => {
								choose(why === "" ? {} : { why });
							}}
							why={choice.why ?? ""}
						/>
					) : null}
				</Section>
			</div>
			{held.can.decide === undefined ? null : (
				<footer className={styles["foot"]}>
					<AskAbout
						ask={(question) => {
							acts.say(t("askMessage", title, question));
						}}
						disabled={acts.pending}
					/>
					{next === undefined || next.id === id ? null : (
						<Button
							data-findings-next=""
							onClick={() => {
								openOne(next.id);
							}}
						>
							{t("nextFinding")}
						</Button>
					)}
				</footer>
			)}
		</>
	);
}

function Fact({ name, children }: { readonly name: string; readonly children: ReactNode }): ReactNode {
	return (
		<div className={styles["fact"]}>
			<dt>{name}</dt>
			<dd>{children}</dd>
		</div>
	);
}

/** The place in the code, which opens the file beside the chat where the reader may. */
function Place({ file, line }: { readonly file: string; readonly line: number | undefined }): ReactNode {
	const t = useWords();
	const openFile = useFileLink(file);
	const words = t("place", file, line);

	return openFile === undefined ? (
		words
	) : (
		<button
			className={styles["place"]}
			onClick={(event) => {
				openFile(line, event.currentTarget);
			}}
			type="button"
		>
			{words}
		</button>
	);
}

interface OptionProps {
	readonly name: string;
	readonly title: string;
	readonly about: string | undefined;
	readonly lines: number | undefined;
	readonly picked: boolean;
	readonly disabled: boolean;
	readonly pick: () => void;
}

function Option({ name, title, about, lines, picked, disabled, pick }: OptionProps): ReactNode {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a radio input can't hold the title, its line and the count.
		<button
			aria-checked={picked}
			className={styles["option"]}
			data-findings-option={name}
			disabled={disabled}
			onClick={pick}
			role="radio"
			type="button"
		>
			<span aria-hidden="true" className={styles["dot"]} />
			<span className={styles["rowWords"]}>
				<span>{title}</span>
				{about === undefined ? null : <Quiet>{about}</Quiet>}
			</span>
			{lines === undefined ? <span className={styles["lines"]}>0</span> : <Lines lines={lines} strong={picked} />}
		</button>
	);
}

function Reason({ why, save }: { readonly why: string; readonly save: (why: string) => void }): ReactNode {
	const t = useWords();
	const field = useId();
	const [text, setText] = useState(why);

	const keep = () => {
		if (text.trim() !== why) {
			save(text.trim());
		}
	};

	return (
		<form
			className={styles["field"]}
			onSubmit={(event) => {
				event.preventDefault();
				keep();
			}}
		>
			<label className={styles["quiet"]} htmlFor={field}>
				{t("reason")}
			</label>
			<Input data-findings-why="" id={field} maxLength={300} onBlur={keep} onValueChange={setText} value={text} />
		</form>
	);
}

function AskAbout({
	ask,
	disabled,
}: {
	readonly ask: (question: string) => void;
	readonly disabled: boolean;
}): ReactNode {
	const t = useWords();
	const [question, setQuestion] = useState<string>();
	const words = question?.trim() ?? "";

	if (question === undefined) {
		return (
			<span className={styles["grow"]}>
				<Button
					data-findings-ask=""
					hierarchy="tertiary"
					onClick={() => {
						setQuestion("");
					}}
				>
					{t("askAbout")}
				</Button>
			</span>
		);
	}

	return (
		<form
			className={styles["ask"]}
			onSubmit={(event) => {
				event.preventDefault();

				if (words !== "") {
					ask(words);
					setQuestion(undefined);
				}
			}}
		>
			<Input
				aria-label={t("question")}
				autoFocus
				data-findings-question=""
				maxLength={2000}
				onValueChange={setQuestion}
				placeholder={t("question")}
				value={question}
			/>
			<Button disabled={disabled || words === ""} hierarchy="secondary" type="submit">
				{t("ask")}
			</Button>
		</form>
	);
}
