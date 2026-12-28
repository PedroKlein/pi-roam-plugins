// The person's pets over whatever page shows: the ones they have, how to get another, and how pets behave.
import { Button, CopyButton, IconButton, Modal } from "@earendil-works/elanor-react";
import {
	CloseIcon,
	DownloadIcon,
	ErrorLine,
	PickRow,
	RowList,
	SheetFrame,
	useAction,
	useMessageText,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useRef, useState } from "react";
import type { Owned } from "../contract.ts";
import { type MyPets, useMine, usePlaces } from "./around.ts";
import { HatchBox } from "./hatch-box.tsx";
import { petFrom, petIn, type Read } from "./import.ts";
import { useMemories } from "./memory.ts";
import type { Pet } from "./pet.ts";
import styles from "./pets-page.module.css";
import { Preview } from "./preview.tsx";
import { SETTINGS } from "./settings.tsx";
import { Sprite } from "./sprite.tsx";
import { STARTERS } from "./starters.ts";
import { useWords } from "./words.ts";

const EVERYTHING = "";

export function PetsPage({ close }: ModalRouteProps): ReactNode {
	const t = useWords();
	const narrow = useNarrowViewport();
	const { ref } = useOverlayCommandScope();

	if (narrow) {
		return (
			<SheetFrame onClose={close} title={t("pets")}>
				<All close={close} />
			</SheetFrame>
		);
	}

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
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
							<Modal.Title>{t("pets")}</Modal.Title>
							<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
								<CloseIcon />
							</Modal.Close>
						</header>
						<All close={close} />
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

function All({ close }: { readonly close: () => void }): ReactNode {
	const t = useWords();
	const mine = useMine();
	const text = useMessageText();

	return (
		<div className={styles["page"]} data-pets-page="">
			<section>
				<h2>{t("yours")}</h2>
				<ul className={styles["owned"]}>
					{mine?.pets.map((owned) => (
						<Mine close={close} key={owned.id} mine={mine} owned={owned} />
					))}
				</ul>
			</section>
			<section>
				<h2>{t("another")}</h2>
				<HatchBox close={close} />
				<Ready />
			</section>
			<section>
				<h2>{t("behaviour")}</h2>
				<RowList>
					{SETTINGS.map(({ preference, title, description, component: Row }) => (
						<Row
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

interface MineProps {
	readonly mine: MyPets;
	readonly owned: Owned;
	readonly close: () => void;
}

function Mine({ mine, owned, close }: MineProps): ReactNode {
	const t = useWords();
	const places = usePlaces();
	const acting = useAction();
	const { forgetAll } = useMemories();
	const [isChanging, setChanging] = useState(false);
	const { id, pet, place } = owned;
	const isCompany = place === null && mine.pets.find((each) => each.place === null)?.id !== id;

	return (
		<li data-owned={pet.name}>
			<div className={styles["about"]}>
				<span className={styles["looks"]}>
					<Sprite label={pet.name} mood="calm" pet={pet} scale={3} />
				</span>
				<span className={styles["grow"]}>
					<b>{pet.name}</b>
					<small>{pet.about}</small>
				</span>
				<CopyButton aria-label={t("copy", pet.name)} copiedLabel={t("copied")} value={() => JSON.stringify(pet)} />
				<IconButton
					aria-label={t("download", pet.name)}
					hierarchy="tertiary"
					onClick={() => {
						download(pet);
					}}
				>
					<DownloadIcon />
				</IconButton>
			</div>
			{mine.isNew ? null : (
				<>
					<RowList>
						<PickRow
							description={isCompany ? t("company") : undefined}
							label={t("lookingAfter")}
							onPick={(picked) => {
								const next = places.find((each) => each.place === picked)?.place ?? null;
								void acting.run(async (context) => mine.send.keep({ id, pet, place: next }, context));
							}}
							options={[
								{ value: EVERYTHING, label: t(mine.pets.length === 1 ? "everything" : "everythingElse") },
								...places.map((each) => ({ value: each.place, label: each.name })),
							]}
							value={place ?? EVERYTHING}
						/>
					</RowList>
					<Memory of={owned} />
					<div className={styles["acts"]}>
						{"sheet" in pet ? null : (
							<Button
								density="compact"
								hierarchy="tertiary"
								onClick={() => {
									setChanging(!isChanging);
								}}
							>
								{t("changeIt")}
							</Button>
						)}
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								forgetAll(id);
								void acting.run(async (context) => mine.send.letGo({ id }, context));
							}}
							pending={acting.pending}
						>
							{t("letGo")}
						</Button>
					</div>
					{isChanging ? <HatchBox close={close} pet={pet} /> : null}
				</>
			)}
			<ErrorLine text={acting.error} />
		</li>
	);
}

function Memory({ of: { id, pet } }: { readonly of: Owned }): ReactNode {
	const t = useWords();
	const { notesOf, forget } = useMemories();
	const notes = notesOf(id);

	return notes.length === 0 ? null : (
		<details className={styles["memory"]} data-pet-memory="">
			<summary>{t("remembers", pet.name, notes.length)}</summary>
			<ul>
				{notes.map(({ text, at }, place) => (
					<li key={`${String(at)} ${text}`}>
						<span className={styles["grow"]}>{text}</span>
						<IconButton
							aria-label={t("forgetThis", text)}
							hierarchy="tertiary"
							onClick={() => {
								forget(id, (one) => one === place);
							}}
						>
							<CloseIcon />
						</IconButton>
					</li>
				))}
			</ul>
		</details>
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

function download(pet: Pet): void {
	const url = URL.createObjectURL(new Blob([JSON.stringify(pet, undefined, "\t")], { type: "application/json" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = `${pet.name.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, "-")}.pet.json`;
	link.click();
	URL.revokeObjectURL(url);
}
