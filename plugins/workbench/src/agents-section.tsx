// Whether real models find the plugin's tools, and what an agent reads about them.
import { Button, Input } from "@earendil-works/elanor-react";
import { type ReactNode, useId, useState } from "react";
import { Doing, Foot, Mark, Quiet, RunButton, type SectionProps } from "./parts.tsx";
import type { AgentsResult, Answer, Ask } from "./results.ts";
import { costOf, modelName } from "./standing.ts";
import { useWords, type Words } from "./words.ts";
import styles from "./workbench.module.css";

export function AgentsSection({ held, acts }: SectionProps): ReactNode {
	const t = useWords();
	const { runs, live } = held.data;
	const [isAdding, setAdding] = useState(false);
	const result = runs.agents?.result;

	const add = (ask: Ask): void => {
		acts.run?.({
			what: "agents",
			asks: [...(result?.asks ?? []), ask],
			...(result === undefined ? {} : { models: result.models }),
		});

		setAdding(false);
	};

	return (
		<>
			<div className={styles["body"]}>
				<header className={styles["headRow"]}>
					<div className={styles["head"]}>
						<h2>{t("understand")}</h2>
						{result === undefined ? <Quiet>{t("agentsEmpty")}</Quiet> : null}
					</div>
					{isAdding || acts.run === undefined ? null : (
						<Button
							data-workbench-add=""
							hierarchy="tertiary"
							onClick={() => {
								setAdding(true);
							}}
						>
							{t("addRequest")}
						</Button>
					)}
				</header>
				{isAdding ? (
					<NewRequest
						add={add}
						cancel={() => {
							setAdding(false);
						}}
						isBusy={live.doing !== undefined}
					/>
				) : null}
				<Doing acts={acts} live={live} what="agents" />
				{result === undefined ? null : <Answers result={result} />}
			</div>
			{result === undefined ? null : (
				<Foot says={t("runsCost", costOf(result))}>
					<RunButton acts={acts} live={live} run={{ what: "agents", models: result.models }}>
						{t("runAgain")}
					</RunButton>
				</Foot>
			)}
		</>
	);
}

interface NewRequestProps {
	readonly isBusy: boolean;
	readonly add: (ask: Ask) => void;
	readonly cancel: () => void;
}

function NewRequest({ isBusy, add, cancel }: NewRequestProps): ReactNode {
	const t = useWords();
	const id = useId();
	const [ask, setAsk] = useState("");
	const [tools, setTools] = useState("");

	return (
		<form
			className={styles["form"]}
			onSubmit={(event) => {
				event.preventDefault();

				add({
					ask: ask.trim(),
					uses: tools
						.split(",")
						.map((tool) => tool.trim())
						.filter((tool) => tool !== ""),
				});
			}}
		>
			<label htmlFor={`${id}-ask`}>
				{t("requestLabel")}
				<Input
					id={`${id}-ask`}
					data-workbench-ask=""
					maxLength={1000}
					onValueChange={setAsk}
					placeholder={t("requestHint")}
					value={ask}
				/>
			</label>
			<label htmlFor={`${id}-uses`}>
				{t("toolsLabel")}
				<Input id={`${id}-uses`} data-workbench-uses="" maxLength={500} onValueChange={setTools} value={tools} />
			</label>
			<div className={styles["buttons"]}>
				<Button hierarchy="tertiary" onClick={cancel} type="button">
					{t("cancel")}
				</Button>
				<Button disabled={isBusy || ask.trim() === ""} type="submit">
					{t("askIt")}
				</Button>
			</div>
		</form>
	);
}

function Answers({ result }: { readonly result: AgentsResult }): ReactNode {
	const t = useWords();
	const { models, asks, answers, cut, reads } = result;
	const [opened, setOpened] = useState<"reads" | "runs">();

	const toggle = (what: "reads" | "runs") => () => {
		setOpened(opened === what ? undefined : what);
	};

	return (
		<>
			<div className={styles["scroll"]}>
				<table className={styles["answers"]}>
					<thead>
						<tr>
							<th scope="col">
								<Quiet>{t("askedPlain")}</Quiet>
							</th>
							{models.map((model, at) => (
								<th key={model} scope="col">
									{modelName(model)}
									<small>
										{t("ofAll", answers.filter((row) => row[at]?.right === true).length, asks.length)}
									</small>
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{asks.map((ask, at) => (
							<tr key={`${String(at)} ${ask.ask}`}>
								<th scope="row">{ask.ask}</th>
								{(answers[at] ?? []).map((answer, model) => (
									<td key={models[model]}>
										<span>
											<Mark tone={answer.right ? "good" : "bad"} />
											{answerWords(answer, ask, t)}
										</span>
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{cut === undefined ? null : (
				<section className={styles["box"]} data-workbench-box="warn">
					<Mark tone="warn" />
					<div className={styles["words"]}>
						<div className={styles["cutHead"]}>
							<b>{t("cutTitle", cut.tools.length)}</b>
							<Quiet>{t("cutSize", cut.characters, cut.limit)}</Quiet>
						</div>
						<div className={styles["bar"]}>
							<span style={{ inlineSize: `${String((100 * cut.limit) / cut.characters)}%` }} />
						</div>
						<p>
							{t(cut.shown === "names" ? "cutNames" : "cutShorter")} <code>{cut.tools.join(", ")}</code>
						</p>
					</div>
				</section>
			)}
			<div className={styles["links"]}>
				<button
					aria-expanded={opened === "reads"}
					className={styles["link"]}
					onClick={toggle("reads")}
					type="button"
				>
					{t("readAsAgent")}
				</button>
				<button aria-expanded={opened === "runs"} className={styles["link"]} onClick={toggle("runs")} type="button">
					{t("fullRuns")}
				</button>
			</div>
			{opened === "reads" ? <pre className={styles["code"]}>{reads}</pre> : null}
			{opened === "runs" ? (
				<dl className={styles["said"]}>
					{asks.flatMap((ask, at) =>
						(answers[at] ?? []).map((answer, model) => (
							<div key={`${String(at)} ${models[model] ?? ""}`}>
								<dt>{`${ask.ask} ${modelName(models[model] ?? "")}`}</dt>
								<dd>
									<Quiet>{answer.used.join(", ")}</Quiet>
									<p>{answer.error ?? answer.said}</p>
								</dd>
							</div>
						)),
					)}
				</dl>
			) : null}
		</>
	);
}

function answerWords({ right, used, error }: Answer, { uses }: Ask, t: Words): string {
	if (error !== undefined) {
		return t("modelFailed");
	}

	const tools = used.join(", ");

	if (right) {
		return tools === "" ? t(uses.length === 0 ? "leftAlone" : "answeredOnly") : tools;
	}

	return tools === "" ? t("usedNone") : t("usedWrong", tools);
}
