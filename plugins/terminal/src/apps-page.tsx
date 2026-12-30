// The saved apps of a session's place and of those above it, and the form that changes one.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ArrowBackIcon,
	ChevronRightIcon,
	CloseIcon,
	ErrorLine,
	useAction,
	useCommandKeys,
	useNarrowViewport,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useState } from "react";
import { type App, AppsKind } from "../contract.ts";
import { commandOf } from "./app-commands.tsx";
import { AppForm } from "./app-form.tsx";
import { type PlaceApps, useAppsHere } from "./apps-here.ts";
import styles from "./apps-page.module.css";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import { useWhere } from "./where-list.tsx";
import { useWords } from "./words.ts";

const INFO = ["info"] as const;

export function AppsPage({ route, close }: ModalRouteProps<SessionId>): ReactNode {
	const t = useWords();
	const { ref } = useOverlayCommandScope();
	const here = useSessionHere(route.value);
	const places = useAppsHere(route.value);

	return (
		<Modal.Root
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport className={styles["viewport"]}>
					<Modal.Popup aria-label={t("apps")} className={styles["popup"]} data-terminal-apps="" ref={ref}>
						{here === undefined || places === undefined ? null : (
							<Apps close={close} here={here} places={places} />
						)}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

interface AppsProps {
	readonly here: SessionHere;
	readonly places: readonly PlaceApps[];
	readonly close: () => void;
}

const newApp = (): App => ({
	id: uuidv7(),
	name: "",
	command: "",
	shows: "window",
	tells: false,
	agents: false,
});

function Apps({ here, places, close }: AppsProps): ReactNode {
	const t = useWords();
	const isNarrow = useNarrowViewport();
	const saving = useAction();
	const own = useWorkspace(here.session, INFO);
	const parent = own.kind === "ready" ? (own.held.data.info.parent ?? undefined) : undefined;
	const place = useWorkspace(parent, INFO);
	const { checkouts } = useWhere(here);
	const all = places.flatMap(({ apps }) => apps);
	const [chosen, setChosen] = useState<App | undefined>(() => (isNarrow ? undefined : all[0]));

	if (place.kind !== "ready") {
		return null;
	}

	const { name: placeName, parent: above } = place.held.data.info;
	const title = above === null ? t("apps") : t("appsIn", placeName);
	const mine = places.find((each) => each.place === parent);
	const of = places.find(({ apps }) => apps.some(({ id }) => id === chosen?.id));
	const { make } = place.held.can;
	const edit = of === undefined ? mine?.held.can.edit : of.held.can.edit;
	const canAdd = mine === undefined ? make !== undefined : mine.held.can.edit !== undefined;

	const save = async (app: App): Promise<void> => {
		const saved = await saving.run(async (ctx) => {
			if (edit !== undefined) {
				await edit.save({ app }, ctx);
			} else if (of === undefined && mine === undefined && make !== undefined) {
				await make.makeThing({ kind: AppsKind.name, name: t("apps"), input: { first: app } }, ctx);
			}
		});

		if (saved.kind === "done") {
			setChosen(isNarrow ? undefined : app);
		}
	};

	const list = (
		<div className={styles["list"]}>
			<header className={styles["head"]}>
				<Modal.Title>{title}</Modal.Title>
				{canAdd ? (
					<Button
						data-terminal-new-app=""
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						onClick={() => {
							setChosen(newApp());
						}}
					>
						{t("newApp")}
					</Button>
				) : null}
				{isNarrow ? <Close close={close} /> : null}
			</header>
			{all.length === 0 ? <p className={styles["quiet"]}>{t("noApps")}</p> : null}
			{places
				.filter(({ apps }) => apps.length > 0)
				.map(({ place: id, name, apps }) => (
					<section key={id}>
						<h3>
							{name ?? t("everywhere")}
							<span className={styles["quiet"]}>{t(name === undefined ? "fromAbove" : "onlyHere")}</span>
						</h3>
						{apps.map((app) => (
							<AppRow
								app={app}
								isChosen={app.id === chosen?.id}
								key={app.id}
								onChoose={() => {
									setChosen(app);
								}}
							/>
						))}
					</section>
				))}
		</div>
	);

	const form =
		chosen === undefined ? null : (
			<div className={styles["panel"]}>
				<header className={styles["panelHead"]}>
					{isNarrow ? (
						<IconButton
							aria-label={t("back")}
							hierarchy="tertiary"
							onClick={() => {
								setChosen(undefined);
							}}
						>
							<ArrowBackIcon />
						</IconButton>
					) : null}
					<h2>{chosen.name === "" ? t("newApp") : chosen.name}</h2>
					<Close close={close} />
				</header>
				<ErrorLine text={saving.error} />
				<AppForm
					app={chosen}
					isPending={saving.pending}
					key={chosen.id}
					onRemove={
						of === undefined || edit === undefined
							? undefined
							: () => {
									void saving
										.run(async (ctx) => edit.remove({ id: chosen.id }, ctx))
										.then(() => {
											setChosen(undefined);
										});
								}
					}
					onSave={edit !== undefined || (of === undefined && canAdd) ? save : undefined}
					repos={checkouts?.workstream ?? []}
				/>
			</div>
		);

	return (
		<>
			{isNarrow && form !== null ? null : list}
			{form ??
				(isNarrow ? null : (
					<div className={styles["panel"]}>
						<header className={styles["panelHead"]}>
							<span />
							<Close close={close} />
						</header>
					</div>
				))}
		</>
	);
}

function Close({ close }: { readonly close: () => void }): ReactNode {
	const t = useWords();

	return (
		<IconButton aria-label={t("close")} hierarchy="tertiary" onClick={close}>
			<CloseIcon />
		</IconButton>
	);
}

interface AppRowProps {
	readonly app: App;
	readonly isChosen: boolean;
	readonly onChoose: () => void;
}

function AppRow({ app, isChosen, onChoose }: AppRowProps): ReactNode {
	const t = useWords();
	const keys = useCommandKeys(commandOf(app));

	return (
		<button aria-pressed={isChosen} className={styles["row"]} data-app={app.name} onClick={onChoose} type="button">
			<span className={styles["words"]}>
				<b>{app.name}</b>
				<code>{app.command}</code>
			</span>
			<span className={styles["quiet"]}>{t(app.shows)}</span>
			{app.key === undefined || keys === null ? null : <kbd className={styles["key"]}>{keys}</kbd>}
			<ChevronRightIcon />
		</button>
	);
}
