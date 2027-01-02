// The small dialog behind "New…, Coordinator": a new session's name, or this session made one.
import { Button, Field, Input, Stack } from "@earendil-works/elanor-react";
import { type Context, type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	PrivateChoice,
	plugin,
	type RouteShape,
	RowList,
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { coordinatorPlugin } from "../plugin.ts";
import styles from "./coordinator.module.css";
import { useAddDesk, useMakeCoordinator } from "./make-coordinator.ts";
import { type Found, usePlaceCoordinator, usePlaceName } from "./place-coordinator.ts";

const INFO = ["info"] as const;

export const NewCoordinator = plugin(coordinatorPlugin.name).modalRoute("new");

/** The dialog's piece of the address: the place it makes one in. */
export const placeRoute: RouteShape<WorkspaceId> = {
	parse: ([place, ...inner]) => (place === undefined ? undefined : { value: place as WorkspaceId, inner }),
	format: (place) => [place],
};

export function NewCoordinatorDialog({ route, close }: ModalRouteProps<WorkspaceId>): ReactNode {
	const { t } = useMessages(messages);
	const place = route.value;
	const hold = useWorkspace(place, INFO);
	const info = hold.kind === "ready" ? hold.held.data.info : undefined;
	const isSession = info?.kind === SessionWorkspace.name;
	const home = isSession ? (info.parent ?? undefined) : info && place;
	const found = usePlaceCoordinator(home);
	const name = usePlaceName(home);

	if (found === undefined || name === undefined) {
		return null;
	}

	return found !== null ? (
		<SheetFrame onClose={close} title={t("hasOne", name)}>
			<HasOne close={close} found={found} />
		</SheetFrame>
	) : (
		<SheetFrame onClose={close} title={t("newCoordinator")}>
			{isSession ? <InSession close={close} session={sessionOf(place)} /> : <InPlace close={close} place={place} />}
		</SheetFrame>
	);
}

/** The coordinator that is there, to open or bring back instead of making another. */
function HasOne({ found, close }: { readonly found: Found; readonly close: () => void }): ReactNode {
	const { t, locale } = useMessages(messages);
	const links = useLinks();
	const action = useAction();
	const { session, usedAt, isArchived, bringBack } = found;
	const when = agoIn(locale, usedAt) ?? t("justNow");
	const said = isArchived ? t(bringBack === undefined ? "cantBringBack" : "archivedWhen", when) : t("lastUsed", when);

	const open = async (): Promise<void> => {
		const done = await action.run(async (context) => bringBack?.(context));

		if (done.kind === "done") {
			links.open({ kind: "workspace", workspace: session });
		}
	};

	return (
		<Stack align="stretch" gap="medium">
			<p className={styles["about"]} data-has-one="">
				{t("oneEach")} {said}
			</p>
			<ErrorLine text={action.error} />
			<div className={styles["actions"]}>
				<Button hierarchy="tertiary" onClick={close}>
					{t("cancel")}
				</Button>
				{isArchived && bringBack === undefined ? null : (
					<Button data-open-it="" hierarchy="primary" onClick={() => void open()} pending={action.pending}>
						{t(isArchived ? "bringItBack" : "openIt")}
					</Button>
				)}
			</div>
		</Stack>
	);
}

const UNITS = [
	["day", 86_400_000],
	["hour", 3_600_000],
	["minute", 60_000],
] as const;

function agoIn(locale: string | undefined, at: number): string | undefined {
	const since = Date.now() - at;
	const [unit, size] = UNITS.find(([, ms]) => since >= ms) ?? [];

	return unit === undefined
		? undefined
		: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-Math.floor(since / size), unit);
}

function InPlace({ place, close }: { readonly place: WorkspaceId; readonly close: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const make = useMakeCoordinator(place);
	const [name, setName] = useState<string>(t("coordinator"));
	const [hidden, setHidden] = useState<boolean | undefined>(undefined);
	const nearest = useNearestDefaults(place);
	const isPrivateHere = nearest.kind === "ready" && nearest.defaults?.shared === false;

	return (
		<Form
			about={t("about")}
			close={close}
			onCreate={make && (async (context) => make({ name: name.trim() || t("coordinator"), hidden }, context))}
		>
			<Field.Root>
				<Field.Label>{t("name")}</Field.Label>
				<Input maxLength={100} onValueChange={setName} value={name} />
			</Field.Root>
			<RowList>
				<PrivateChoice checked={hidden ?? isPrivateHere} onChange={setHidden} />
			</RowList>
		</Form>
	);
}

function InSession({ session, close }: { readonly session: SessionId; readonly close: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const add = useAddDesk();

	const create = async (context: Context): Promise<SessionId> => {
		await add(session, context);

		return session;
	};

	return <Form about={t("aboutHere")} close={close} onCreate={create} />;
}

function Form({
	about,
	close,
	onCreate,
	children,
}: {
	readonly about: string;
	readonly close: () => void;
	readonly onCreate: ((context: Context) => Promise<SessionId>) | undefined;
	readonly children?: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction();

	const create = async (): Promise<void> => {
		if (onCreate === undefined) {
			return;
		}

		const made = await action.run(onCreate);

		if (made.kind === "done") {
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				void create();
			}}
		>
			<Stack align="stretch" gap="medium">
				<p className={styles["about"]}>{about}</p>
				{children}
				<ErrorLine text={action.error} />
				<div className={styles["actions"]}>
					<Button hierarchy="tertiary" onClick={close}>
						{t("cancel")}
					</Button>
					<Button
						data-create=""
						disabled={onCreate === undefined}
						hierarchy="primary"
						pending={action.pending}
						type="submit"
					>
						{t("create")}
					</Button>
				</div>
			</Stack>
		</form>
	);
}
