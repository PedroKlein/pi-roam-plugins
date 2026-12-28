import type { ReactNode } from "react";
import type { Blank } from "../contract.ts";
import styles from "./routines.module.css";

/** A prompt with its blanks set apart: each its value, or what it asks for. */
export function Filled({ text, blanks }: { readonly text: string; readonly blanks: readonly Blank[] }): ReactNode {
	return text.split(/(\{\{\s*[a-z][a-z0-9_]*\s*\}\})/).map((part, at) => {
		const blank = at % 2 === 1 ? blanks.find(({ key }) => key === part.slice(2, -2).trim()) : undefined;

		return blank === undefined ? (
			part
		) : (
			<mark className={styles["blank"]} key={`${String(at)} ${blank.key}`}>
				{blank.value || blank.label}
			</mark>
		);
	});
}
