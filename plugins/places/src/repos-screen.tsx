import { Button, Heading, Input, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import type { ReposKind } from "../contract.ts";
import { messages } from "../messages.ts";

interface Hit {
	readonly identity: string;
	readonly detail: string;
}

const URL_START = /^(https?:\/\/|ssh:\/\/|git@)/;

type Held = Pick<ThingViewProps<typeof ReposKind, ["repos", "references", "connections"]>, "held">["held"];

/**
 * The repos, each with Remove; a search over local repos, the person's and their orgs' remote repos, or a URL; then the
 * references and connections, each with Remove.
 */
export function ReposScreen({ held }: { readonly held: Held }): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const edit = held.can.edit;
	const [query, setQuery] = useState("");
	const [local, setLocal] = useState<readonly Hit[]>([]);
	const [remote, setRemote] = useState<readonly Hit[] | undefined>(undefined);
	const [cloning, setCloning] = useState<string | undefined>(undefined);
	const typed = query.trim();

	const searchLocal = async (text: string): Promise<void> => {
		setQuery(text);
		setRemote(undefined);

		if (edit === undefined || text.trim().length < 2 || URL_START.test(text.trim())) {
			setLocal([]);

			return;
		}

		const result = await action.overlap(async (ctx) => edit.local({ query: text.trim() }, ctx));

		if (result.kind === "done") {
			setLocal(result.value.map((r) => ({ identity: r.identity, detail: r.path })));
		}
	};

	const searchRemote = async (): Promise<void> => {
		if (edit === undefined) {
			return;
		}

		const result = await action.run(async (ctx) => edit.remote({ query: typed }, ctx));

		if (result.kind === "done") {
			setRemote(result.value.map((r) => ({ identity: r.identity, detail: r.description })));
		}
	};

	const cloneAndAdd = async (repo: string): Promise<void> => {
		if (edit === undefined) {
			return;
		}

		setCloning(repo);
		await action.overlap(async (ctx) => edit.clone({ repo }, ctx));
		setCloning(undefined);
	};

	const row = (hit: Hit, label: string, onClick: () => void): JSX.Element => (
		<Stack key={hit.identity} direction="row" gap="small">
			<Text>{hit.detail === "" ? hit.identity : `${hit.identity} — ${hit.detail}`}</Text>
			<Button
				hierarchy="secondary"
				pending={cloning === hit.identity}
				disabled={held.data.repos.includes(hit.identity)}
				onClick={onClick}
			>
				{label}
			</Button>
		</Stack>
	);

	return (
		<Stack gap="medium">
			<Stack gap="small">
				{held.data.repos.length === 0 && <Text>{t("noRepos")}</Text>}
				{held.data.repos.map((repo) => (
					<Stack key={repo} direction="row" gap="small">
						<Text>{repo}</Text>
						{edit !== undefined && (
							<Button
								hierarchy="secondary"
								onClick={() => void action.run(async (ctx) => edit.remove({ repo }, ctx))}
							>
								{t("remove")}
							</Button>
						)}
					</Stack>
				))}
			</Stack>
			{edit !== undefined && (
				<Stack gap="small">
					<Input placeholder={t("searchLocal")} value={query} onValueChange={(v: string) => void searchLocal(v)} />
					{URL_START.test(typed) && (
						<Button hierarchy="secondary" pending={cloning === typed} onClick={() => void cloneAndAdd(typed)}>
							{t("addUrl")}
						</Button>
					)}
					{local.map((hit) =>
						row(hit, t("add"), () => void action.run(async (ctx) => edit.add({ repo: hit.identity }, ctx))),
					)}
					{!URL_START.test(typed) && (
						<Button hierarchy="secondary" disabled={typed.length < 2} onClick={() => void searchRemote()}>
							{t("searchRemote")}
						</Button>
					)}
					{remote?.length === 0 && <Text>{t("noHits")}</Text>}
					{remote?.map((hit) => row(hit, t("cloneAdd"), () => void cloneAndAdd(hit.identity)))}
				</Stack>
			)}
			<LinksBlock held={held} />
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Stack>
	);
}

/** The references and connections, each with Remove; agents add them (or place.json does). */
function LinksBlock({ held }: { readonly held: Held }): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const edit = held.can.edit;
	const { references, connections } = held.data;

	return (
		<Stack gap="small">
			<Heading level={3}>{t("references")}</Heading>
			{references.length === 0 && <Text>{t("noReferences")}</Text>}
			{references.map((r) => (
				<Stack key={r.repo} direction="row" gap="small">
					<Text>{r.reason === "" ? r.repo : `${r.repo} — ${r.reason}`}</Text>
					{edit !== undefined && (
						<Button
							hierarchy="secondary"
							onClick={() => void action.run(async (ctx) => edit.unrefer({ repo: r.repo }, ctx))}
						>
							{t("remove")}
						</Button>
					)}
				</Stack>
			))}
			<Heading level={3}>{t("connections")}</Heading>
			{connections.length === 0 && <Text>{t("noConnections")}</Text>}
			{connections.map((c) => (
				<Stack key={`${c.from} ${c.kind} ${c.to}`} direction="row" gap="small">
					<Text>{`${c.from} ${c.kind} ${c.to}${c.note === "" ? "" : ` — ${c.note}`}`}</Text>
					{edit !== undefined && (
						<Button
							hierarchy="secondary"
							onClick={() =>
								void action.run(async (ctx) => edit.disconnect({ from: c.from, to: c.to, kind: c.kind }, ctx))
							}
						>
							{t("remove")}
						</Button>
					)}
				</Stack>
			))}
			<Text>{t("linksNote")}</Text>
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Stack>
	);
}
