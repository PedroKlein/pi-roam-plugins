import { Button, Stack, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import type { MemoryKind } from "../contract.ts";
import { messages } from "../messages.ts";

/** The memory's Markdown, saved on Save by those who may edit it. */
export function MemoryScreen({ held }: Pick<ThingViewProps<typeof MemoryKind, ["text"]>, "held">): JSX.Element {
	const { t } = useMessages(messages);
	const [draft, setDraft] = useState<string | undefined>(undefined);
	const action = useAction(held);
	const edit = held.can.edit;
	const text = draft ?? held.data.text;

	const save = async (): Promise<void> => {
		if (edit === undefined) {
			return;
		}

		const result = await action.run(async (ctx) => edit.set({ text }, ctx));

		if (result.kind === "done") {
			setDraft(undefined);
		}
	};

	return (
		<Stack gap="small">
			<TextArea monospace rows={24} value={text} disabled={edit === undefined} onValueChange={setDraft} />
			{edit !== undefined && (
				<Button pending={action.pending} disabled={draft === undefined} onClick={() => void save()}>
					{t("save")}
				</Button>
			)}
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Stack>
	);
}
