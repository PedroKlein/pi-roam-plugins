// What the plugin added to the chat: the summary of a branch that was left, or where a copied chat works now.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import type { ReactNode } from "react";
import type { Note } from "../contract.ts";
import { BranchIcon } from "./icons.tsx";
import styles from "./tree.module.css";
import { useWords } from "./words.ts";

export function NoteCard({ entry: { data } }: { readonly entry: { readonly data: Note } }): ReactNode {
	const t = useWords();

	return data.kind === "moved" ? (
		<p className={styles["moved"]} data-tree-note="moved">
			<BranchIcon />
			<span>{t("moved", data.folder)}</span>
		</p>
	) : (
		<details className={styles["summary"]} data-tree-note="summary" open>
			<summary>
				<BranchIcon />
				{t("summaryOf")}
			</summary>
			<div className={styles["text"]}>
				<Markdown text={data.text} />
			</div>
		</details>
	);
}
