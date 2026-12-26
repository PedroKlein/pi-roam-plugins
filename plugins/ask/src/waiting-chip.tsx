import { Button } from "@earendil-works/elanor-react";
import { ChatBubbleIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { useWaitingForms } from "./waiting-forms.ts";

/** Under the composer while questions of its conversation wait out of sight: leads back to the first of them. */
export function WaitingChip({ where }: ComposerButtonProps): ReactNode {
	const { t } = useMessages(messages);
	const forms = useWaitingForms({ session: where.session, conversation: where.conversation });
	const [first] = forms;

	if (first === undefined) {
		return null;
	}

	return (
		<Button
			data-ask-waiting=""
			hierarchy="secondary"
			onClick={() => {
				first.element.scrollIntoView({ block: "center" });
			}}
		>
			<ChatBubbleIcon />
			{t(
				"waiting",
				forms.reduce((sum, { questions }) => sum + questions, 0),
			)}
		</Button>
	);
}
