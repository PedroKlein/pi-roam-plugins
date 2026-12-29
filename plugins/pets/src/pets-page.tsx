// The person's pets over whatever page shows: the ones here and put away, how to get another, how all of them behave, and
// the settings of one.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import {
	CloseIcon,
	ErrorLine,
	RowList,
	SheetFrame,
	useAction,
	useMessageText,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useRef, useState } from "react";
import type { Owned } from "../contract.ts";
import { type MyPets, useAway, useMine, usePlaces } from "./around.ts";
import { HatchBox } from "./hatch-box.tsx";
import { petFrom, petIn, type Read } from "./import.ts";
import { useKeeping } from "./keeping.ts";
import { MoveButton } from "./move-button.tsx";
import { PetSettings } from "./pet-settings.tsx";
import styles from "./pets-page.module.css";
import { Preview } from "./preview.tsx";
import { SETTINGS } from "./settings.tsx";
import { useSetups } from "./setups.ts";
import { Sprite } from "./sprite.tsx";
import { STARTERS } from "./starters.ts";
import { useWords } from "./words.ts";

export function PetsPage({ close }: ModalRouteProps): ReactNode {
	const t = useWords();
	const narrow = useNarrowViewport();
	const { ref } = useOverlayCommandScope();
	const mine = useMine();
	const away = useAway();
	const [openId, setOpen] = useState<string>();
	const open = [...(mine?.pets ?? []), ...away].find(({ id }) => id !== "" && id === openId);

	const back =
		open === undefined ? undefined : (
			<Button
				density="compact"
				hierarchy="tertiary"
				onClick={() => {
					setOpen(undefined);
				}}
			>
				‹ {t("allPets")}
			</Button>
		);

	const content = (title: ReactNode) =>
		mine === undefined || open === undefined ? (
			<All away={away} close={close} mine={mine} onOpen={setOpen} />
		) : (
			<PetSettings
				close={close}
				isHere={mine.pets.includes(open)}
				key={open.id}
				mine={mine}
				owned={open}
				title={title}
			/>
		);

	if (narrow) {
		return (
			<SheetFrame onClose={close} title={open?.pet.name ?? t("pets")}>
				{back}
				{content(null)}
			</SheetFrame>
		);
	}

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
				<Modal.Viewport>
					<Modal.Popup className={styles["popup"]} ref={ref}>
						<header className={styles["head"]}>
							{back ?? <Modal.Title>{t("pets")}</Modal.Title>}
							<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
								<CloseIcon />
							</Modal.Close>
						</header>
						{content(<Modal.Title>{open?.pet.name}</Modal.Title>)}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

function All(props: {
	readonly mine: MyPets | undefined;
	readonly away: readonly Owned[];
	readonly onOpen: (id: string) => void;
	readonly close: () => void;
}): ReactNode {
	const { mine, away, onOpen, close } = props;
	const t = useWords();
	const text = useMessageText();

	return (
		<div className={styles["page"]} data-pets-page="">
			<section>
				<h2>{t("yours")}</h2>
				{mine?.pets.length === 0 ? <small>{t("nobodyHere")}</small> : null}
				<ul className={styles["owned"]}>
					{mine?.pets.map((owned) => (
						<Row isHere key={owned.id} mine={mine} onOpen={onOpen} owned={owned} />
					))}
				</ul>
			</section>
			{mine === undefined || away.length === 0 ? null : (
				<section data-pets-away="">
					<h2>{t("putAway")}</h2>
					<small>{t("awayHint")}</small>
					<ul className={styles["owned"]}>
						{away.map((owned) => (
							<Row isHere={false} key={owned.id} mine={mine} onOpen={onOpen} owned={owned} />
						))}
					</ul>
				</section>
			)}
			<section>
				<h2>{t("another")}</h2>
				<HatchBox close={close} />
				<Ready />
			</section>
			<section>
				<h2>{t("behaviour")}</h2>
				<RowList>
					{SETTINGS.map(({ preference, title, description, component: Setting }) => (
						<Setting
							description={description === undefined ? undefined : text(description)}
							key={preference.name}
							label={text(title)}
						/>
					))}
				</RowList>
			</section>
		</div>
	);
}

function Row(props: {
	readonly mine: MyPets;
	readonly owned: Owned;
	readonly isHere: boolean;
	readonly onOpen: (id: string) => void;
}): ReactNode {
	const { mine, owned, isHere, onOpen } = props;
	const { id, pet, place } = owned;
	const t = useWords();
	const opening = useAction();
	const keep = useKeeping(mine.send);
	const places = usePlaces();
	const { model } = useSetups().of(id);
	const everything = t(mine.pets.length === 1 ? "everything" : "everythingElse");
	const what = places.find((each) => each.place === place)?.name ?? everything;
	const isCompany = place === null && mine.pets.find((each) => each.place === null)?.id !== id;

	return (
		<li data-owned={pet.name}>
			<div className={styles["about"]}>
				<span className={styles["looks"]}>
					<Sprite label={pet.name} mood={isHere ? "calm" : "sleep"} pet={pet} scale={3} />
				</span>
				<span className={styles["grow"]}>
					<b>{pet.name}</b>
					<small>{pet.about}</small>
					{isHere ? (
						<small>{isCompany ? t("company") : t("looksAfter", what, model?.model ?? t("sessionsModel"))}</small>
					) : null}
				</span>
				<Button
					aria-label={t("settingsOf", pet.name)}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						if (id !== "") {
							onOpen(id);

							return;
						}

						void opening.run(async (ctx) => {
							onOpen(await keep(owned, ctx));
						});
					}}
					pending={opening.pending}
				>
					{t("settings")}
				</Button>
				<MoveButton isHere={isHere} owned={owned} send={mine.send} />
			</div>
			<ErrorLine text={opening.error} />
		</li>
	);
}

/** The pets that come with the plugin, and one somebody shared. */
function Ready(): ReactNode {
	const t = useWords();
	const [read, setRead] = useState<Read>();
	const picker = useRef<HTMLInputElement>(null);
	const pet = read !== undefined && "pet" in read ? read.pet : undefined;

	return (
		<>
			<ul className={styles["ready"]}>
				{STARTERS.map((starter) => (
					<li key={starter.name}>
						<button
							aria-pressed={pet === starter}
							onClick={() => {
								setRead({ pet: starter });
							}}
							type="button"
						>
							<Sprite mood="calm" pet={starter} scale={2} />
							{starter.name}
						</button>
					</li>
				))}
			</ul>
			<div className={styles["acts"]}>
				<input
					aria-label={t("paste")}
					className={styles["paste"]}
					data-pet-paste=""
					onChange={({ currentTarget }) => {
						const text = currentTarget.value.trim();
						setRead(text === "" ? undefined : petIn(text));
					}}
					placeholder={t("paste")}
				/>
				<input
					accept=".json,.png,.webp"
					aria-label={t("openFile")}
					data-pet-file=""
					hidden
					multiple
					onChange={({ currentTarget }) => {
						const files = [...(currentTarget.files ?? [])];
						currentTarget.value = "";

						petFrom(files).then(setRead, () => {
							setRead({ wrong: "" });
						});
					}}
					ref={picker}
					type="file"
				/>
				<Button hierarchy="secondary" onClick={() => picker.current?.click()}>
					{t("openFile")}
				</Button>
			</div>
			<small>{t("openHint")}</small>
			{read !== undefined && "wrong" in read ? <ErrorLine text={t("noPet", read.wrong)} /> : null}
			{pet === undefined ? null : <Preview key={JSON.stringify(pet)} pet={pet} />}
		</>
	);
}
