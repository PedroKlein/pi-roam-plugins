// What is kept about a repo, on a page of its own: who uses it, what was left there, and how reviews work there.
import { Button, Switch, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingViewProps, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import type { Left, ReviewKind, Rule } from "../contract.ts";
import type { REVIEW_READ } from "./acts.ts";
import styles from "./findings.module.css";
import { Quiet, Section } from "./parts.tsx";
import { useWords } from "./words.ts";

const SHOWN = 4;

const RULES = [
	{ rule: "proof", title: "ruleProof", about: "ruleProofAbout" },
	{ rule: "hold", title: "ruleHold", about: "ruleHoldAbout" },
	{ rule: "ask", title: "ruleAsk", about: "ruleAskAbout" },
] as const;

export function RepoPage({ held }: ThingViewProps<typeof ReviewKind, typeof REVIEW_READ>): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const [all, setAll] = useState(false);
	const { review, memory } = held.data;
	const decide = held.can.decide;
	const left = memory.left.toReversed();
	const shown = all ? left : left.slice(0, SHOWN);

	return (
		<div className={styles["page"]} data-findings-repo={review.repo}>
			<header className={styles["head"]}>
				<h1>{t("findingsIn", review.repo.split("/").at(-1) ?? review.repo)}</h1>
				<Quiet>{t("finished", memory.fixed, left.length)}</Quiet>
			</header>
			<UsedBy
				key={memory.who}
				save={
					decide === undefined
						? undefined
						: (text) => {
								void action.overlap(async (context) => decide.who({ text }, context));
							}
				}
				text={memory.who}
			/>
			<Section
				end={
					all || left.length <= SHOWN ? null : (
						<Button
							data-findings-all=""
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								setAll(true);
							}}
						>
							{t("showAll", left.length)}
						</Button>
					)
				}
				title={t("leftOnPurpose")}
			>
				{left.length === 0 ? <Quiet>{t("nothingLeft")}</Quiet> : null}
				<ul className={styles["rows"]}>
					{shown.map((each) => (
						<li className={styles["row"]} data-findings-left={each.id} data-minor="true" key={each.id}>
							<div className={styles["rowWords"]}>
								<span>{each.title}</span>
								<Quiet>{whyOf(each, t)}</Quiet>
							</div>
							<time className={styles["lines"]} dateTime={new Date(each.at).toISOString()}>
								{dayOf(each.at, t("today"))}
							</time>
							{decide === undefined ? null : (
								<Button
									aria-label={`${t("bringBack")}: ${each.title}`}
									density="compact"
									disabled={action.pending}
									hierarchy="tertiary"
									onClick={() => {
										void action.overlap(async (context) => decide.bringBack({ id: each.id }, context));
									}}
								>
									{t("bringBack")}
								</Button>
							)}
						</li>
					))}
				</ul>
			</Section>
			<Section title={t("howItWorks")}>
				<ul className={styles["rows"]}>
					{RULES.map(({ rule, title, about }) => (
						<RuleRow
							about={t(about)}
							change={
								decide === undefined
									? undefined
									: (on) => {
											void action.overlap(async (context) => decide.rule({ rule, on }, context));
										}
							}
							key={rule}
							on={memory.rules[rule]}
							rule={rule}
							title={t(title)}
						/>
					))}
				</ul>
			</Section>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</div>
	);
}

function whyOf({ changed, said, why }: Left, t: ReturnType<typeof useWords>): string {
	if (changed) {
		return t("changedSince");
	}

	return said ? t("youWrote", why) : why;
}

interface UsedByProps {
	readonly text: string;
	readonly save: ((text: string) => void) | undefined;
}

function UsedBy({ text, save }: UsedByProps): ReactNode {
	const t = useWords();
	const field = useId();
	const [draft, setDraft] = useState(text);

	return (
		<form
			className={styles["field"]}
			onSubmit={(event) => {
				event.preventDefault();
				save?.(draft.trim());
			}}
		>
			<label htmlFor={field}>{t("usedBy")}</label>
			<TextArea
				data-findings-used-by=""
				disabled={save === undefined}
				id={field}
				maxLength={4000}
				onValueChange={setDraft}
				placeholder={t("usedByHint")}
				rows={3}
				value={draft}
			/>
			<div className={styles["fieldFoot"]}>
				<Quiet>{t("usedByAbout")}</Quiet>
				{draft.trim() === text ? null : (
					<Button data-findings-save="" density="compact" type="submit">
						{t("save")}
					</Button>
				)}
			</div>
		</form>
	);
}

interface RuleRowProps {
	readonly rule: Rule;
	readonly title: string;
	readonly about: string;
	readonly on: boolean;
	readonly change: ((on: boolean) => void) | undefined;
}

function RuleRow({ rule, title, about, on, change }: RuleRowProps): ReactNode {
	return (
		<li className={styles["row"]}>
			<div className={styles["rowWords"]}>
				<span>{title}</span>
				<Quiet>{about}</Quiet>
			</div>
			<Switch.Root
				aria-label={title}
				checked={on}
				data-findings-rule={rule}
				disabled={change === undefined}
				onCheckedChange={(next) => {
					change?.(next);
				}}
			>
				<Switch.Thumb />
			</Switch.Root>
		</li>
	);
}

function dayOf(at: number, today: string): string {
	const day = new Date(at);

	return day.toDateString() === new Date().toDateString()
		? today
		: day.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
