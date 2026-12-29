// Carries the chat up to a message on in a session of its own, beside this one.
import { Checkbox, Input, SelectionControlAndLabel } from "@earendil-works/elanor-react";
import { type Context, sessionOf, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHost, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useEffect, useId, useState } from "react";
import { Tree } from "../contract.ts";
import type { ChatTree, SentNode } from "./chat-tree.ts";
import { Form } from "./form.tsx";
import styles from "./tree.module.css";
import type { Node } from "./tree.ts";
import { saidBy, sentAt, useWords } from "./words.ts";

interface SessionFormProps {
	readonly chat: ChatTree;
	readonly node: SentNode;
	readonly onClose: () => void;
}

export function SessionForm({ chat: { session, main, held }, node, onClose }: SessionFormProps): ReactNode {
	const t = useWords();
	const field = useId();
	const host = useHost();
	const links = useLinks();
	const action = useAction(held);
	const here = useWorkspace(session, ["info"]);
	const info = here.kind === "ready" ? here.held.data.info : undefined;
	const parent = info?.parent ?? undefined;
	const place = useWorkspace(parent, ["info"]);
	const agent = useSessionAgent(session, ["conversations"]);
	const [name, setName] = useState(saidBy(node, t).slice(0, 60));
	const [wantsWorktree, setWantsWorktree] = useState(false);
	const canWorktree = useInRepository(held, main);
	const read = held.can.read;
	const makes = place.kind === "ready" ? place.held.can.make : undefined;

	const cantMake =
		info !== undefined &&
		(parent === undefined || place.kind === "unavailable" || (place.kind === "ready" && makes === undefined));

	const running =
		agent.kind === "ready"
			? agent.held.data.conversations.rows.find(({ conversation }) => conversation === main)
			: undefined;

	const make = async (context: Context): Promise<WorkspaceId | undefined> => {
		if (place.kind !== "ready" || makes === undefined || running === undefined || read === undefined) {
			return undefined;
		}

		const { conversation } = node.branch;

		const worktree = wantsWorktree
			? await held.can.configure?.addWorktree({ conversation: main, name }, context)
			: undefined;

		const location = worktree ?? running.location;

		let workspace: WorkspaceId | undefined;

		try {
			({ workspace } = await makes.makeWorkspace(
				{
					kind: SessionWorkspace.name,
					name,
					input: {
						model: running.model,
						location: location === null ? null : { kind: "folder", location },
						...(info?.present === true && info.private ? { shared: false } : {}),
					},
				},
				context,
			));

			const copy = sessionOf(workspace);

			await host.root(async (ctx) => {
				const made = withTicks(await ctx.get(Tree, { session: copy }), "configure");

				if (made === undefined) {
					throw new Error(t("notCopied"));
				}

				for (let start = 0, last = false; !last; ) {
					const piece = await read.copy({ conversation, turn: node.turn.entry, start }, ctx);

					await made.fill(
						{ start, ...piece, ...(worktree === undefined ? {} : { worktree: worktree.folder }) },
						ctx,
					);

					start += piece.text.length;
					last = piece.last;
				}
			}, context);

			return workspace;
		} catch (error) {
			if (workspace !== undefined) {
				await place.held.can.move?.removeWorkspace({ workspace }, context);
			}

			if (worktree !== undefined) {
				await held.can.configure?.removeWorktree({ conversation: main, folder: worktree.folder }, context);
			}

			throw error;
		}
	};

	const open = async () => {
		const made = await action.run(make);

		if (made.kind === "done" && made.value !== undefined) {
			onClose();
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<Form
			disabled={name.trim() === "" || makes === undefined || running === undefined}
			error={action.error ?? (cantMake ? t("cantMake") : undefined)}
			onClose={onClose}
			onSubmit={() => void open()}
			pending={action.pending}
			submit={t("create")}
			title={t("openSession")}
		>
			<div className={styles["field"]}>
				<label htmlFor={field}>{t("branchName")}</label>
				<Input autoFocus id={field} maxLength={120} onValueChange={setName} value={name} />
			</div>
			<dl className={styles["facts"]}>
				<dt>{t("copies")}</dt>
				<dd>{t("upTo", countTo(node), sentAt(node.turn.at, t))}</dd>
				{place.kind === "ready" ? (
					<>
						<dt>{t("project")}</dt>
						<dd>{place.held.data.info.name}</dd>
					</>
				) : null}
			</dl>
			{canWorktree ? (
				<div>
					<SelectionControlAndLabel
						control={
							<Checkbox.Root
								checked={wantsWorktree}
								data-tree-worktree=""
								onCheckedChange={(on: boolean) => {
									setWantsWorktree(on);
								}}
							>
								<Checkbox.Indicator />
							</Checkbox.Root>
						}
					>
						{t("ownWorktree")}
					</SelectionControlAndLabel>
					<p className={styles["hint"]}>{t("ownWorktreeHint")}</p>
				</div>
			) : null}
		</Form>
	);
}

function countTo(node: Node | undefined): number {
	let count = 0;

	for (let at = node; at !== undefined; at = at.before) {
		count++;
	}

	return count;
}

function useInRepository(held: ChatTree["held"], conversation: ChatTree["main"]): boolean {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { run } = useAction(held);
	const [found, setFound] = useState(false);

	useEffect(() => {
		void run(async (context) => held.can.read?.inRepository({ conversation }, context)).then((asked) => {
			setFound(asked.kind === "done" && asked.value === true);
		});
	}, [run, held, conversation]);

	return found;
}
