// Under the composer while its session may do something unasked: what, given by whom and until when, and Take back. The
// list is the one Pi Roam shows for an agent's Admin.
import { Button } from "@earendil-works/elanor-react";
import { epochNow, idOf, NO_TIME, type SessionId } from "@earendil-works/pi-roam/v1";
import {
	ActionRow,
	ErrorLine,
	inEffectOf,
	Popover,
	RowList,
	SheetFrame,
	useAction,
	useMessages,
	useNarrowViewport,
	usePopup,
	useSheet,
	useThing,
	useThings,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState } from "react";
import { GuardKind, type Pass } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./guard.module.css";
import { passesOf } from "./passes.ts";
import { ShieldIcon } from "./shield-icon.tsx";

const READ = ["passes"] as const;

const SHEET = "guard-passes";

const NONE: readonly Pass[] = [];

/** What `session` is allowed now, less as each ends. */
function useCurrent(passes: readonly Pass[], session: SessionId): readonly Pass[] {
	const [now, setNow] = useState(epochNow);
	const current = passesOf(passes, session, now);
	const next = Math.min(...current.map(({ until }) => (until === NO_TIME ? Infinity : until)));

	useEffect(() => {
		if (next === Infinity) {
			return undefined;
		}

		const timer = setTimeout(
			() => {
				setNow(epochNow());
			},
			Math.max(next - epochNow(), 0) + 100,
		);

		return () => {
			clearTimeout(timer);
		};
	}, [next]);

	return current;
}

/** A rule's name inside a sentence. */
const inSentence = (name: string): string =>
	/^(?:Git|SQL)\b/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);

export function PassesChip({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <Passes session={session} />;
}

function Passes({ session }: { readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const sheet = useSheet();
	const popup = usePopup();
	const things = useThings(session, { kind: GuardKind });
	const row = things.kind === "ready" ? inEffectOf(things.rows, GuardKind.name) : undefined;
	const hold = useThing(GuardKind, session, row === undefined ? undefined : idOf(GuardKind, row), READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const passes = useCurrent(held?.data.passes ?? NONE, session);
	const action = useAction(held);
	const edit = held?.can.edit;
	const open = sheet.isOpen(SHEET);

	if (passes.length === 0 && !open) {
		return null;
	}

	const takeBack = (rules: string[]) => () => {
		if (edit !== undefined) {
			void action.run(async (ctx) => edit.takeBack({ session, rules }, ctx));
		}
	};

	const list = (
		<>
			<RowList data={{ "data-guard-passes": "" }}>
				{passes.map(({ rule, name, by, until }) => (
					<ValueRow
						control={
							edit === undefined ? undefined : (
								<Button
									data-guard-take-back={rule}
									density="compact"
									disabled={action.pending}
									hierarchy="secondary"
									onClick={takeBack([rule])}
								>
									{t("takeBack")}
								</Button>
							)
						}
						description={until === NO_TIME ? t("passOpen", by) : t("passUntil", by, until)}
						key={rule}
						label={name}
					/>
				))}
				{edit !== undefined && passes.length > 1 ? (
					<ActionRow
						danger
						data={{ "data-guard-take-back-all": "" }}
						disabled={action.pending}
						label={t("takeBackAll")}
						onChoose={takeBack(passes.map(({ rule }) => rule))}
					/>
				) : null}
			</RowList>
			<ErrorLine text={action.error} />
		</>
	);

	const inSheet = narrow || open;

	const trigger = (
		<Button
			className={styles["chip"]}
			data-guard-passes-chip=""
			density="compact"
			hierarchy="tertiary"
			iconStart={<ShieldIcon />}
			onClick={
				inSheet
					? () => {
							sheet.open(SHEET);
						}
					: undefined
			}
		>
			<span className={styles["chipText"]}>
				{t("passes", passes.map(({ name }) => inSentence(name)).join(", "))}
			</span>
		</Button>
	);

	if (inSheet) {
		return (
			<>
				{passes.length === 0 ? null : trigger}
				{open ? (
					<SheetFrame
						onClose={() => {
							sheet.close();
						}}
						title={t("passesTitle")}
					>
						{list}
					</SheetFrame>
				) : null}
			</>
		);
	}

	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger render={trigger} />
			<Popover.Portal>
				<Popover.Positioner align="start" side="top" sideOffset={4}>
					<Popover.Popup aria-label={t("passesTitle")} className={styles["popup"]} data-guard-popup="">
						{list}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
