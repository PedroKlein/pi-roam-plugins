// The people on a mockup: a colour each, the same on everyone's page, their faces, who is here, and their cursors.
import { Button, Popover } from "@earendil-works/elanor-react";
import { callerKeyOf, type PersonId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useEvents, useMessages, usePeople as useSharedWith } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import type { Author, Can, Here, Line, Motion, Note, Pick } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./people.module.css";
import type { AskedMockup, HeldMockup } from "./screen-frame.tsx";

/** Pi Roam's sender colours, in the order people get them. */
const SENDERS = [1, 4, 2, 3, 6, 5] as const;
const CURSOR_LINGER_MS = 30_000;

const CAN = { all: "canAll", join: "canJoin", look: "canLook" } as const satisfies Record<Can, string>;

/** Someone a comment can ask. */
export interface Who {
	readonly person: PersonId;
	readonly name: string;
}

/** What a face or a name is drawn from. */
export interface People {
	readonly me: string;
	/** Whether someone else has the mockup open. */
	readonly isShared: boolean;
	/** Those who have it open, each once, oneself first. */
	readonly here: readonly Here[];
	/** The others who may answer here, whether they have it open or not. */
	readonly others: readonly Who[];
	/** Everyone's, for what they wrote. */
	readonly names: readonly string[];
	readonly colorOf: (author: Author) => string;
	/** "You" for oneself. */
	readonly nameOf: (author: Author) => string;
}

export function usePeople(held: AskedMockup, workspace: WorkspaceId): People {
	const { t } = useMessages(messages);
	const { me, here, comments, notes, picks } = held.data;
	const shared = useSharedWith(workspace);
	const members = shared.kind === "ready" ? shared.rows : undefined;

	return useMemo(() => {
		const order = orderOf({ comments, notes, picks, here });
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
	}, [me, here, comments, notes, picks, members, t]);
}

/** Everyone's key, in the order they first did something; those who only look come last. */
function orderOf(on: {
	readonly comments: readonly Line[];
	readonly notes: readonly Note[];
	readonly picks: readonly Pick[];
	readonly here: readonly Here[];
}): readonly string[] {
	const wrote = [...on.comments.flatMap((line) => line.wrote), ...on.notes]
		.toSorted((a, b) => a.at - b.at)
		.map(({ by }) => by);

	return [
		...new Set(
			[...wrote, ...on.picks.map(({ by }) => by), ...on.here.map(({ by }) => by)]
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

/** Who has the mockup open, with what each may do, and a way to see what they see. */
export function WhoIsHere({
	people,
	onFollow,
}: {
	readonly people: People;
	readonly onFollow: (key: string) => void;
}): ReactNode {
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
									{by.key === people.me ? null : (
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
export function Cursors({
	held,
	page,
	people,
}: {
	readonly held: HeldMockup;
	readonly page: string;
	readonly people: People;
}): ReactNode {
	const [cursors, setCursors] = useState<Readonly<Record<string, At & { readonly at: number }>>>({});

	useEvents(held.can.read?.motion, ({ value: { key, moving } }) => {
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
