// The page's aliases: a line each with the model answering now, opening to the providers it is tried on.
import { Button } from "@earendil-works/elanor-react";
import type { ModelId } from "@earendil-works/pi-roam/v1/providers";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import { messages } from "../messages.ts";
import { type ListProps, Mark, type State } from "./list.tsx";
import styles from "./page.module.css";
import { attempts, type Candidate, inOrder } from "./setup.ts";

export function AliasList({ setup, rests, now, names, configure, onOpen }: ListProps): ReactNode {
	const { t } = useMessages(messages);
	const [shown, setShown] = useState<ModelId | undefined>(setup.aliases[0]?.alias);

	if (setup.aliases.length === 0) {
		return <p className={styles["note"]}>{t("aliasHint")}</p>;
	}

	const order = [...new Set([...inOrder(setup), ...setup.providers.map(({ provider }) => provider)])];

	return setup.aliases.map(({ alias, models }) => {
		const [answering] = attempts(setup, rests, alias, now);

		const stateOf = ({ provider }: Candidate): State => {
			const rest = rests.find((row) => row.provider === provider);

			if (provider === answering?.provider) {
				return { tone: "live", text: t("answering") };
			}

			if (rest !== undefined) {
				return { tone: "resting", text: t("restingUntil", rest.until) };
			}

			return { tone: "quiet", text: t(inOrder(setup).includes(provider) ? "ready" : "onlyPinned") };
		};

		const chain = order
			.flatMap((provider) => models.filter((cell) => cell.provider === provider))
			.map((cell) => ({ ...cell, state: stateOf(cell) }));

		return (
			<Alias
				alias={alias}
				answering={answering}
				chain={chain}
				configurable={configure !== undefined}
				key={alias}
				left={setup.providers.length - models.length}
				names={names}
				onOpen={onOpen}
				onToggle={() => {
					setShown(shown === alias ? undefined : alias);
				}}
				shown={shown === alias}
			/>
		);
	});
}

interface AliasProps extends Pick<ListProps, "names" | "onOpen"> {
	readonly alias: ModelId;
	readonly answering: Candidate | undefined;
	readonly chain: readonly (Candidate & { readonly state: State })[];
	readonly left: number;
	readonly configurable: boolean;
	readonly shown: boolean;
	readonly onToggle: () => void;
}

function Alias({ alias, answering, chain, left, configurable, shown, names, onOpen, onToggle }: AliasProps) {
	const { t } = useMessages(messages);
	const id = useId();
	const said = chain.map(({ provider, state }) => `${names.provider(provider)}: ${state.text}`).join(", ");

	return (
		<section aria-label={alias} data-gateway-row={alias}>
			<button
				aria-controls={id}
				aria-expanded={shown}
				className={styles["alias"]}
				data-gateway-alias={alias}
				onClick={onToggle}
				type="button"
			>
				<strong className={styles["name"]}>{alias}</strong>
				<span className={styles["now"]} data-gateway-now="">
					{answering === undefined ? (
						t("notChosen")
					) : (
						<>
							{names.model(answering.provider, answering.model)}{" "}
							<small>{t("onProvider", names.provider(answering.provider))}</small>
						</>
					)}
				</span>
				<span aria-label={said} className={styles["track"]} role="img" title={said}>
					{chain.map(({ provider, state }) => (
						<i data-tone={state.tone} key={provider} />
					))}
				</span>
				<span aria-hidden="true" className={styles["sign"]}>
					{shown ? "–" : "+"}
				</span>
			</button>
			{shown ? (
				<div className={styles["chain"]} id={id}>
					<ol>
						{chain.map((cell, at) => {
							const content = (
								<>
									<span className={styles["provider"]}>{names.provider(cell.provider)}</span>
									<span className={styles["model"]}>{names.model(cell.provider, cell.model)}</span>
									<Mark state={cell.state} />
								</>
							);

							const look = {
								className: styles["cell"],
								"data-gateway-cell": names.provider(cell.provider),
								"data-tone": cell.state.tone,
							};

							return (
								<li key={cell.provider}>
									<span className={styles["place"]}>{at + 1}</span>
									{configurable ? (
										<button
											{...look}
											onClick={() => {
												onOpen({ kind: "model", alias, provider: cell.provider });
											}}
											type="button"
										>
											{content}
										</button>
									) : (
										<div {...look}>{content}</div>
									)}
								</li>
							);
						})}
					</ol>
					{configurable ? (
						<div className={styles["more"]}>
							{left === 0 ? null : (
								<Button
									data-gateway-more=""
									density="compact"
									hierarchy="tertiary"
									onClick={() => {
										onOpen({ kind: "model", alias });
									}}
								>
									{t(chain.length === 0 ? "firstModel" : "anotherProvider", left)}
								</Button>
							)}
							<Button
								className={styles["remove"]}
								data-gateway-remove-alias=""
								density="compact"
								hierarchy="tertiary"
								onClick={() => {
									onOpen({ kind: "alias", alias });
								}}
								semantic="neutral"
							>
								{t("remove")}
							</Button>
						</div>
					) : null}
				</div>
			) : null}
		</section>
	);
}
