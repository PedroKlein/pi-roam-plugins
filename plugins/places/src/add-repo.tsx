import { Button, Input, Stack } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useState } from "react";
import { messages } from "../messages.ts";
import { repoWords } from "./connections.ts";
import { useOverlap } from "./overlap.ts";
import styles from "./places.module.css";
import type { ReposHeld } from "./repos-section.tsx";

interface Hit {
	readonly identity: string;
	readonly detail: string;
}

const URL_START = /^(https?:\/\/|ssh:\/\/|git@)/;

/** One field over the repos on this machine, the person's and their orgs' on GitHub, and any pasted URL. */
export function AddRepoSheet({
	held,
	find,
	onAdded,
	onClose,
}: {
	readonly held: ReposHeld;
	readonly find: NonNullable<ReposHeld["can"]["find"]>;
	/** Called with the folder of each repo added. */
	readonly onAdded?: (path: string) => void;
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [query, setQuery] = useState("");
	const [local, setLocal] = useState<readonly Hit[] | undefined>(undefined);
	const [remote, setRemote] = useState<readonly Hit[] | undefined>(undefined);
	const [cloning, setCloning] = useState<string | undefined>(undefined);
	const typed = query.trim();
	const pasted = URL_START.test(typed);
	const { overlap, error } = useOverlap(held);

	useEffect(() => {
		if (pasted) {
			return;
		}

		let live = true;

		void overlap(async (ctx) => find.local({ query: typed }, ctx)).then((result) => {
			if (live && result.kind === "done") {
				setLocal(result.value.map((r) => ({ identity: r.identity, detail: r.path })));
			}
		});

		return () => {
			live = false;
		};
	}, [overlap, find, typed, pasted]);

	const searchRemote = async (): Promise<void> => {
		const result = await action.run(async (ctx) => find.remote({ query: typed }, ctx));

		if (result.kind === "done") {
			setRemote(result.value.map((r) => ({ identity: r.identity, detail: r.description })));
		}
	};

	const clone = async (repo: string): Promise<void> => {
		setCloning(repo);
		const result = await overlap(async (ctx) => find.clone({ repo }, ctx));
		setCloning(undefined);

		if (result.kind === "done") {
			onAdded?.(result.value);
		}
	};

	const addLocal = async ({ identity: repo, detail: path }: Hit): Promise<void> => {
		const result = await action.run(async (ctx) => find.add({ repo }, ctx));

		if (result.kind === "done") {
			onAdded?.(path);
		}
	};

	const group = (title: string, hits: readonly Hit[], label: string, add: (hit: Hit) => void): JSX.Element => (
		<section>
			<h3 className={styles["groupTitle"]}>{title}</h3>
			{hits.length === 0 ? (
				<p className={styles["empty"]}>{t("noHits")}</p>
			) : (
				<ul className={styles["list"]}>
					{hits.map((hit) => {
						const { identity, detail } = hit;

						return (
							<li key={identity} className={styles["hit"]}>
								<span className={styles["grow"]}>
									<strong>{repoWords(identity).name}</strong>{" "}
									<span className={styles["quiet"]}>{repoWords(identity).owner}</span>
									{detail !== "" && <span className={styles["hitDetail"]}>{detail}</span>}
								</span>
								<Button
									hierarchy="tertiary"
									pending={cloning === identity}
									onClick={() => {
										add(hit);
									}}
								>
									{label}
								</Button>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);

	const isNew = (hit: Hit): boolean => !held.data.repos.includes(hit.identity);

	return (
		<SheetFrame title={t("addRepo")} onClose={onClose}>
			<Stack align="stretch" gap="large">
				<Input
					aria-label={t("searchRepos")}
					autoFocus
					placeholder={t("searchRepos")}
					value={query}
					onValueChange={(text: string) => {
						setQuery(text);
						setRemote(undefined);
					}}
				/>
				{pasted ? (
					<Button className={styles["ownWidth"]} pending={cloning === typed} onClick={() => void clone(typed)}>
						{t("addUrl")}
					</Button>
				) : (
					<>
						{(typed !== "" || local?.some(isNew) === true) &&
							local !== undefined &&
							group(t("onMachine"), local.filter(isNew), t("add"), (hit) => void addLocal(hit))}
						{remote === undefined ? (
							<Button
								className={styles["ownWidth"]}
								disabled={typed.length < 2}
								hierarchy="secondary"
								pending={action.pending}
								onClick={() => void searchRemote()}
							>
								{t("searchRemote")}
							</Button>
						) : (
							group(t("onGitHub"), remote.filter(isNew), t("cloneAdd"), ({ identity }) => void clone(identity))
						)}
					</>
				)}
				{(action.error ?? error) !== undefined && <ErrorLine text={action.error ?? error} />}
			</Stack>
		</SheetFrame>
	);
}
