import { plugin } from "@earendil-works/pi-roam/v1/web";
import type { AnswerFootProps } from "@earendil-works/pi-roam/v1/web/transcript";

const tree = plugin("pedroklein.tree");

/** The tree beside the chat. */
export const TreePane = tree.sidePart<undefined>("pane");

/** The row under an answer, for another plugin that replaces Pi's: Roam draws one plugin's row, not both. */
export const TreeAnswerFoot = tree.component<AnswerFootProps>("answer-foot");
