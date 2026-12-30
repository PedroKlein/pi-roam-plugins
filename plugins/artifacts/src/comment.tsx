// What people and Pi say about a part: a pin on it, and its thread or a new comment in a box of their own.
import { CheckIcon, CloseIcon, ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { messages } from "../messages.ts";
import type { Part } from "../share/contract.ts";
import { useEscape } from "../share/escape.ts";
import type { CommentProps, NewCommentProps, PinProps, RingProps } from "../share/web.tsx";
import styles from "./comments.module.css";
import { useRoom, useWords } from "./room.tsx";
import { standingOf } from "./standing.tsx";
import { Thread } from "./thread.tsx";
import { Write, type Written } from "./write.tsx";

export function Ring({ box: { x, y, w, h }, isHint = false }: RingProps): ReactNode {
	const style: CSSProperties = { left: x, top: y, width: w, height: h };

	return <div aria-hidden="true" className={styles["ring"]} data-hint={isHint || undefined} style={style} />;
}

export function Pin({ line, box }: PinProps): ReactNode {
	const { t } = useMessages(messages);
	const { comments, people, open, setOpen } = useRoom();
	const words = useWords();
	const { id, part, first } = line;
	const standing = standingOf(line);
	const mine = comments.filter((each) => !each.resolved && each.first.by.key === people.me);
	const mark = first.by.key === people.me ? String(mine.indexOf(line) + 1) : first.by.name.charAt(0).toUpperCase();
	const sign = first.by.agent ? t("pi") : mark;
	const isOpen = open?.comment === id;

	return (
		<button
			aria-expanded={isOpen}
			aria-label={t("commentOn", part.name || words.whole, people.nameOf(first.by))}
			className={styles["pin"]}
			data-comment={id}
			onClick={() => {
				setOpen(isOpen ? undefined : { comment: id });
			}}
			style={{ left: box.x + box.w, top: box.y, background: people.colorOf(first.by) }}
			type="button"
		>
			{standing === "answered" || standing === "resolved" ? <CheckIcon /> : sign}
		</button>
	);
}

export function Comment({ line, isGone = false }: CommentProps): ReactNode {
	const { setOpen } = useRoom();

	const close = (): void => {
		setOpen(undefined);
	};

	return (
		<Aside on={line.on} onClose={close} part={line.part}>
			<Thread isGone={isGone} line={line} onClose={close} />
		</Aside>
	);
}

export function NewComment({ draft: { on, part, box, size }, onClose, now }: NewCommentProps): ReactNode {
	const { t } = useMessages(messages);
	const { talk, people, pi, setOpen } = useRoom();
	const action = useAction(talk);
	const isHere = useRef(false);
	const first = pi === undefined ? undefined : now;

	useEffect(() => {
		isHere.current = true;

		return () => {
			isHere.current = false;
		};
	}, []);

	const add = async ({ text, asks, toPi }: Written): Promise<boolean> => {
		const { join } = talk.can;
		const id = crypto.randomUUID();
		const spot = { x: share(box.x + box.w, size.w), y: share(box.y, size.h) };

		if (join === undefined) {
			return false;
		}

		const { kind } = await action.run(async (context) =>
			join.comment({ id, on, part, spot, text, asks: [...asks] }, context),
		);

		if (kind !== "done") {
			return false;
		}

		// Who closed it meanwhile, or began another comment, is not brought back to this one.
		if (isHere.current) {
			onClose();

			if (first === undefined || !toPi) {
				setOpen({ comment: id });
			}
		}

		if (toPi) {
			await pi?.send([id]);
		}

		return true;
	};

	return (
		<Aside on={on} onClose={onClose} part={part}>
			<ErrorLine text={action.error} />
			<Write
				action={t(first === undefined ? "add" : "comment")}
				hint={people.isShared ? t("onlyYou") : undefined}
				isPending={action.pending}
				isPiHere={pi !== undefined}
				label={t("yourComment")}
				now={first}
				onCancel={first === undefined ? onClose : undefined}
				onWritten={add}
				people={people}
				placeholder={first?.hint ?? t("commentHint")}
			/>
		</Aside>
	);
}

function Aside({
	on,
	part,
	onClose,
	children,
}: {
	readonly on: string;
	readonly part: Part;
	readonly onClose: () => void;
	readonly children: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const words = useWords();
	useEscape(onClose);

	return (
		<fieldset className={styles["aside"]} data-aside="">
			<header className={styles["head"]}>
				<small>{t("partOn", part.name || words.whole, words.piece(on))}</small>
				<button aria-label={t("close")} onClick={onClose} type="button">
					<CloseIcon />
				</button>
			</header>
			{children}
		</fieldset>
	);
}

function share(part: number, whole: number): number {
	return Math.min(1, Math.max(0, part / whole));
}
