import type { Level } from "../contract.ts";
import type { Words } from "./words.ts";

/** What a level lets a run do, in words. */
export const levelWords = (level: Level, t: Words): { readonly name: string; readonly note: string } =>
	({
		read: { name: t("read"), note: t("readNote") },
		edit: { name: t("editFiles"), note: t("editNote") },
		commands: { name: t("commands"), note: t("commandsNote") },
	})[level];
