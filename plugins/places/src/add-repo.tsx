import { Button, Input, Stack } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useState } from "react";
import { messages } from "../messages.ts";
import { repoWords } from "./connections.ts";
import { identityOf } from "./identity.ts";
import { useOverlap } from "./overlap.ts";
import styles from "./places.module.css";
import type { ReposHeld } from "./repos-section.tsx";

interface Hit {
	readonly identity: string;
	readonly detail: string;
}

type Offered = Awaited<ReturnType<NonNullable<ReposHeld["can"]["find"]>["offered"]>>;

const URL_START = /^(https?:\/\/|ssh:\/\/|git@)/;

/** How long the person has stopped typing before other plugins are asked. */
const PAUSE_MS = 300;

/**
 * One field over the repos on this machine, those other plugins offer, the person's and their orgs' on GitHub, and any
 * pasted URL. Without the right to this machine there are only the offered ones and the URL, and nothing is cloned.
 */
export function AddRepoSheet({
	held,
	find,
	onAdded,
	onClose,
}: {
	readonly held: ReposHeld;
	readonly find: NonNullable<ReposHeld["can"]["find"]>;
	/** Called with the identity of each repo added. */
	readonly onAdded?: (repo: string) => void;
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [query, setQuery] = useState("");
	const [local, setLocal] = useState<readonly Hit[] | undefined>(undefined);
	const [remote, setRemote] = useState<readonly Hit[] | undefined>(undefined);
	const [offered, setOffered] = useState<Offered | undefined>(undefined);
	const [cloning, setCloning] = useState<string | undefined>(undefined);
	const typed = query.trim();
	const pasted = URL_START.test(typed);
	const { overlap, error } = useOverlap(held);

	// All of them once: the server asks a login shell for the list each time.
	useEffect(() => {
		let live = true;

		void overlap(async (ctx) => find.local({ query: "" }, ctx)).then((result) => {
			if (live && result.kind === "done") {
				setLocal(result.value.map((r) => ({ identity: r.identity, detail: r.path })));
			}
		});

		return () => {
			live = false;
		};
	}, [overlap, find]);

	useEffect(() => {
		let live = true;

		const timer = setTimeout(
			() => {
				void overlap(async (ctx) => find.offered({ query: pasted ? "" : typed }, ctx)).then((result) => {
					if (live && result.kind === "done") {
						setOffered(result.value);
					}
				});
			},
			typed === "" ? 0 : PAUSE_MS,
		);

		return () => {
			live = false;
			clearTimeout(timer);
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
			onAdded?.(identityOf(repo) ?? repo);
		}
	};

	const add = async ({ identity: repo }: Hit): Promise<void> => {
		const result = await action.run(async (ctx) => find.add({ repo }, ctx));

		if (result.kind === "done") {
			onAdded?.(repo);
		}
	};

	const group = (title: string, hits: readonly Hit[], label: string, onAdd: (hit: Hit) => void): JSX.Element => (
		<section key={title}>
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
										onAdd(hit);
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
	const isLocal = (hit: Hit): boolean => local?.some(({ identity }) => identity === hit.identity) === true;
	const onMachine =
		local?.filter((hit) => isNew(hit) && hit.identity.toLowerCase().includes(typed.toLowerCase())) ?? [];
	const device = offered?.device === true;

	const sources = (offered?.sources ?? []).map(({ source, repos, problem }) => ({
		source,
		problem,
		hits: repos
			.map(({ identity, description }) => ({ identity, detail: description }))
			.filter((hit) => isNew(hit) && !isLocal(hit)),
	}));

	const isOffered = (hit: Hit): boolean =>
		sources.some(({ hits }) => hits.some(({ identity }) => identity === hit.identity));

	const gitHub =
		remote === undefined ? (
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
			group(
				t(sources.length === 0 ? "onGitHub" : "onYourGitHub"),
				remote.filter((hit) => isNew(hit) && !isOffered(hit)),
				t("cloneAdd"),
				({ identity }) => void clone(identity),
			)
		);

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
						{t(device ? "addUrl" : "addUrlOnly")}
					</Button>
				) : (
					<>
						{device &&
							local !== undefined &&
							(typed !== "" || onMachine.length > 0) &&
							group(t("onMachine"), onMachine, t("add"), (hit) => void add(hit))}
						{sources
							.filter(({ hits }) => hits.length > 0)
							.map(({ source, hits }) => group(source, hits, t("add"), (hit) => void add(hit)))}
						{!device &&
							sources.length > 0 &&
							sources.every(({ hits, problem }) => hits.length === 0 && problem === "") && (
								<p className={styles["empty"]}>{t("noHits")}</p>
							)}
						{sources
							.filter(({ problem }) => problem !== "")
							.map(({ source, problem }) => (
								<ErrorLine key={source} text={t("sourceFailed", source, problem)} />
							))}
						{device && gitHub}
					</>
				)}
				{(action.error ?? error) !== undefined && <ErrorLine text={action.error ?? error} />}
			</Stack>
		</SheetFrame>
	);
}
