// The people on an artifact: a colour each, the same on everyone's page, their faces, who is here, and their cursors.
import { Button, Popover } from "@earendil-works/elanor-react";
import { callerKeyOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Held, useEvents, useMessages, usePeople as useSharedWith } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import { messages } from "../messages.ts";
import type { Author, Can, Here, Line, Motion, Talk } from "../share/contract.ts";
import type { People, RoomProps, TALK_READ } from "../share/web.tsx";
import styles from "./people.module.css";
import { useRoom } from "./room.tsx";

/** Pi Roam's sender colours, in the order people get them. */
const SENDERS = [1, 4, 2, 3, 6, 5] as const;
const CURSOR_LINGER_MS = 30_000;
const NOTHING = [] as const;

const CAN = { all: "canAll", join: "canJoin", look: "canLook" } as const satisfies Record<Can, string>;

export function usePeople(
	{ data: { me, here, comments } }: Held<typeof Talk, typeof TALK_READ>,
	workspace: WorkspaceId,
	acts: RoomProps["acts"] = NOTHING,
): People {
	const { t } = useMessages(messages);
	const shared = useSharedWith(workspace);
	const members = shared.kind === "ready" ? shared.rows : undefined;

	return useMemo(() => {
		const order = orderOf(comments, acts, here);
		const rank = ({ by }: Here): number => (by.key === me ? -1 : order.indexOf(by.key));

		const present = here
			.filter(({ by }, at) => here.findIndex((each) => each.by.key === by.key) === at)
			.toSorted((a, b) => rank(a) - rank(b));

		const known = (members ?? []).flatMap(({ party, name, role }) =>
			party.kind === "person" ? [{ person: party.person, name, role }] : [],
		);

		return {
			me,
			others: known
				.filter(({ person, role }) => role !== "viewer" && callerKeyOf({ kind: "person", person }) !== me)
				.map(({ person, name }) => ({ person, name })),
			names: [...new Set(known.map(({ name }) => name))],
			isShared: present.some(({ by }) => by.key !== me),
			here: present,
			colorOf: ({ key, agent }) => {
				const at = Math.max(0, order.indexOf(key)) % SENDERS.length;

				return agent
					? "var(--semantic-color-text-primary)"
					: `var(--semantic-color-text-message-sender-${String(SENDERS[at])})`;
			},
			nameOf: ({ key, name }) => (key === me ? t("you") : name),
		};
	}, [me, here, comments, acts, members, t]);
}

/** Everyone's key, in the order they first did something; those who only look come last. */
function orderOf(
	comments: readonly Line[],
	acts: NonNullable<RoomProps["acts"]>,
	here: readonly Here[],
): readonly string[] {
	const wrote = comments.flatMap((line) => line.wrote);
	const timed = [...wrote, ...acts.filter(({ at }) => at !== undefined)];

	return [
		...new Set(
			[...timed.toSorted((a, b) => (a.at ?? 0) - (b.at ?? 0)), ...acts.filter(({ at }) => at === undefined), ...here]
				.map(({ by }) => by)
				.filter(({ agent }) => !agent)
				.map(({ key }) => key),
		),
	];
}

export function Face({ who, people }: { readonly who: Author; readonly people: People }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<span aria-hidden="true" className={styles["face"]} style={{ background: people.colorOf(who) }}>
			{who.agent ? t("pi") : who.name.charAt(0).toUpperCase()}
		</span>
	);
}

/** Who has the artifact open, with what each may do, and a way to see what they see. */
export function WhoIsHere({ onFollow }: { readonly onFollow: ((key: string) => void) | undefined }): ReactNode {
	const { people } = useRoom();
	const { t } = useMessages(messages);
	const [isOpen, setOpen] = useState(false);

	if (!people.isShared) {
		return null;
	}

	return (
		<Popover.Root onOpenChange={setOpen} open={isOpen}>
			<Popover.Trigger className={styles["here"]} data-here="">
				<span className={styles["faces"]}>
					{people.here.slice(0, 5).map(({ by }) => (
						<Face key={by.key} people={people} who={by} />
					))}
				</span>
				{t("here", people.here.length)}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="end" side="bottom" sideOffset={8}>
					<Popover.Popup className={styles["popup"]}>
						<ul className={styles["list"]}>
							{people.here.map(({ by, can }) => (
								<li key={by.key}>
									<Face people={people} who={by} />
									<span className={styles["who"]}>
										{people.nameOf(by)}
										<small>{t(CAN[can])}</small>
									</span>
									{by.key === people.me || onFollow === undefined ? null : (
										<Button
											density="compact"
											hierarchy="secondary"
											onClick={() => {
												setOpen(false);
												onFollow(by.key);
											}}
										>
											{t("follow")}
										</Button>
									)}
								</li>
							))}
						</ul>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

type At = Extract<Motion["moving"], { kind: "cursor" }>;

/** The others' cursors, where they point on this page. */
export function Cursors({ page }: { readonly page: string }): ReactNode {
	const { talk, people } = useRoom();
	const [cursors, setCursors] = useState<Readonly<Record<string, At & { readonly at: number }>>>({});

	useEvents(talk.can.read?.motion, ({ value: { key, moving } }) => {
		if (key === people.me || moving.kind === "sees") {
			return;
		}

		setCursors((before) => {
			const { [key]: _gone, ...rest } = before;

			return moving.kind === "away" ? rest : { ...rest, [key]: { ...moving, at: Date.now() } };
		});
	});

	useEffect(() => {
		const timer = setInterval(() => {
			setCursors((before) => {
				const still = Object.entries(before).filter(([, { at }]) => Date.now() - at < CURSOR_LINGER_MS);

				return still.length === Object.keys(before).length ? before : Object.fromEntries(still);
			});
		}, 5000);

		return () => {
			clearInterval(timer);
		};
	}, []);

	return people.here.map(({ by }) => {
		const at = cursors[by.key];

		return at?.page !== page ? null : (
			<div
				aria-hidden="true"
				className={styles["cursor"]}
				data-cursor={by.name}
				key={by.key}
				style={
					{
						"--color": people.colorOf(by),
						"--x": `${String(at.x)}px`,
						"--y": `${String(at.y)}px`,
					} as CSSProperties
				}
			>
				<svg aria-hidden="true" viewBox="0 0 20 22">
					<path d="M2 2l15 9-7 1.5L7 20z" />
				</svg>
				<span>{by.name}</span>
			</div>
		);
	});
}
