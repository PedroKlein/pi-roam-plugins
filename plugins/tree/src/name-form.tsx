import { Input } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import type { Branch } from "../contract.ts";
import type { ChatTree } from "./chat-tree.ts";
import { Form } from "./form.tsx";
import styles from "./tree.module.css";
import { useWords } from "./words.ts";

interface NameFormProps {
	readonly chat: ChatTree;
	readonly branch: Branch;
	readonly onClose: () => void;
}

export function NameForm({ chat: { held }, branch, onClose }: NameFormProps): ReactNode {
	const t = useWords();
	const field = useId();
	const action = useAction(held);
	const [name, setName] = useState(branch.name ?? "");

	const save = async () => {
		const { conversation } = branch;
		const { kind } = await action.run(async (ctx) => held.can.configure?.rename({ conversation, name }, ctx));

		if (kind === "done") {
			onClose();
		}
	};

	return (
		<Form
			error={action.error}
			onClose={onClose}
			onSubmit={() => void save()}
			pending={action.pending}
			submit={t("save")}
			title={t("name")}
		>
			<div className={styles["field"]}>
				<label htmlFor={field}>{t("branchName")}</label>
				<Input autoFocus id={field} maxLength={60} onValueChange={setName} value={name} />
			</div>
		</Form>
	);
}
