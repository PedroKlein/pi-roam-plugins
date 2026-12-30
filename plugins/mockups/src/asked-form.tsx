// Someone's question from a comment, in the Inbox of the one it is for: the part it is about, the thread, and a place
// to answer. The answer is a reply in the thread.
import { Button, TextArea } from "@earendil-works/elanor-react";
import {
	ErrorLine,
	type RequestFormProps,
	useAction,
	useMessages,
	usePageSlot,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type CSSProperties, type ReactNode, useId, useState } from "react";
import { type Line, type MockupId, MockupKind, type Screen } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./asked-form.module.css";
import { boxOf, Ring } from "./comments.tsx";
import { sizeOn } from "./drawn.ts";
import type { Box } from "./frame-talk.ts";
import { LargeView, largeRoute, OpenAt } from "./large.tsx";
import { usePeople } from "./people.tsx";
import { ASKED_READ, type AskedMockup, ScreenFrame } from "./screen-frame.tsx";
import { Said } from "./thread.tsx";

const CROP = { w: 300, h: 250 } as const;
const LARGEST = 0.77;

type Props = RequestFormProps<
	{ readonly mockup: MockupId; readonly comment: string; readonly text: string },
	{ readonly text: string }
>;

export function AskedForm(props: Props): ReactNode {
	const { input, workspace, canAnswer, refreshing } = props;
	const hold = useThing(MockupKind, workspace, input.mockup, ASKED_READ);

	if ((!canAnswer && !refreshing) || hold.kind !== "ready") {
		return null;
	}

	return <Question {...props} held={hold.held} />;
}

function Question(props: Props & { readonly held: AskedMockup }): ReactNode {
	const { held, input, workspace, request, compact } = props;
	const { t } = useMessages(messages);
	const people = usePeople(held, workspace);
	const action = useAction(held);
	const field = useId();
	const [, setOpenAt] = usePageSlot(OpenAt);
	const { comments, screens, name } = held.data;
	const { mockup, comment } = input;
	const line = comments.find(({ id }) => id === comment);
	const screen = screens.find(({ id }) => id === line?.screen);
	const { join } = held.can;
	const text = props.draft?.text ?? "";
	const words = text.trim();
	const isPending = action.pending || props.pending;

	if (line === undefined || screen === undefined || !line.asks.some((ask) => ask.request === request)) {
		return isPending ? null : (
			<div className={styles["form"]}>
				<p>{t("notNeeded")}</p>
				<div className={styles["acts"]}>
					<Button hierarchy="secondary" onClick={() => void props.decline()}>
						{t("close")}
					</Button>
				</div>
			</div>
		);
	}

	const answer = (): void => {
		if (join !== undefined && words !== "") {
			void action.run(async (context) => join.reply({ comment, text: words }, context));
		}
	};

	const refuse = (): void => {
		if (join !== undefined) {
			void action.run(async (context) => join.stopWaiting({ comment, request }, context));
		}
	};

	return (
		<div className={styles["form"]} data-asked="">
			<small>
				{t("askedAbout", t("partOn", line.part.name || t("wholeScreen"), screen.option ?? screen.title), name)}
			</small>
			<div className={styles["about"]}>
				{compact ? null : <Crop held={held} line={line} screen={screen} />}
				<div className={styles["said"]}>
					<Said held={held} line={line} people={people} />
				</div>
			</div>
			<label htmlFor={field}>{t("yourAnswer")}</label>
			<TextArea
				disabled={isPending}
				id={field}
				maxLength={4000}
				onValueChange={(next) => {
					props.setDraft({ text: next });
				}}
				rows={3}
				value={text}
			/>
			<ErrorLine text={action.error} />
			<div className={styles["acts"]}>
				<Button disabled={words === ""} onClick={answer} pending={isPending}>
					{t("answer")}
				</Button>
				<Button disabled={isPending} hierarchy="secondary" onClick={refuse}>
					{t("noAnswer")}
				</Button>
				<button
					className={styles["open"]}
					onClick={() => {
						setOpenAt({ mockup, comment });
						openModalRoute(LargeView, largeRoute.format({ workspace, mockup }));
					}}
					type="button"
				>
					{t("openIn", name)}
				</button>
			</div>
		</div>
	);
}

/** The screen around the part the question is about. */
function Crop({
	held,
	line,
	screen,
}: {
	readonly held: AskedMockup;
	readonly line: Line;
	readonly screen: Screen;
}): ReactNode {
	const [boxes, setBoxes] = useState<readonly (Box | null)[]>([]);
	const [parts] = useState([line.part]);
	const { w, h } = sizeOn(screen, "session");
	const box = boxOf(line, { w, h }, boxes[0]);
	const k = Math.max(CROP.w / w, Math.min(LARGEST, (CROP.w - 24) / Math.max(1, box.w)));

	const shift = (from: number, size: number, whole: number, room: number): number =>
		Math.min(0, Math.max(room - whole * k, room / 2 - (from + size / 2) * k));

	const x = shift(box.x, box.w, w, CROP.w);
	const y = shift(box.y, box.h, h, CROP.h);

	return (
		<div aria-hidden="true" className={styles["crop"]} style={{ inlineSize: CROP.w, blockSize: CROP.h }}>
			<div
				style={
					{
						inlineSize: w,
						blockSize: h,
						transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(k)})`,
						"--k": k,
						"--u": 1,
					} as CSSProperties
				}
			>
				<ScreenFrame
					held={held}
					onBoxes={setBoxes}
					parts={parts}
					screen={screen}
					stage="session"
					title={screen.title}
					version={screen.version}
				/>
				<Ring box={box} />
			</div>
		</div>
	);
}
