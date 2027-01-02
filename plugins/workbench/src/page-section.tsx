// The test Pi's page: use it, point at a part to see what draws it, and see where else a plugin can go.
import { Button, Input } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import type { Act } from "../contract.ts";
import { Doing, Place, Quiet, RunButton, type SectionProps } from "./parts.tsx";
import { around, PLACES, type PlaceId, placeOf, type Rect } from "./places.ts";
import type { Part, Screen } from "./results.ts";
import { useWords } from "./words.ts";
import styles from "./workbench.module.css";

type Mode = "use" | "point";

const TEXT_MAX = 60;
/** The height that a place's name takes above its frame. */
const LABEL = 28;
const ROAM = "/pi-roam/plugins/";

/** Whether the plugin in `folder` draws a part. The test Pi may know the folder by another path, when it is a link. */
const isOf = ({ plugin }: Part, folder: string): boolean =>
	!plugin.includes(ROAM) && plugin.split("/").at(-1) === folder.split("/").at(-1);

export function PageSection({ held, acts, large }: SectionProps & { readonly large?: ReactNode }): ReactNode {
	const t = useWords();
	const { folder, title: name, live } = held.data;
	const { use } = held.can;
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap, pending, error } = useAction();
	const [screen, setScreen] = useState<Screen>();
	const [mode, setMode] = useState<Mode>("point");
	const [pointed, setPointed] = useState<Part>();
	const [picked, setPicked] = useState<PlaceId>("Below");
	const isOpen = live.open && use !== undefined;

	const look = (act?: Act): void => {
		void overlap(async (context) => use?.screen(act === undefined ? {} : { act }, context)).then((answer) => {
			if (answer.kind === "done" && answer.value !== undefined) {
				setScreen(answer.value);
				setPointed(undefined);
			}
		});
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: once for each test Pi
	useEffect(() => {
		if (isOpen) {
			look();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- once for each test Pi
	}, [isOpen]);

	const parts = screen?.parts ?? [];
	const mine = parts.filter((part) => isOf(part, folder));
	const place = PLACES.find(({ id }) => id === picked);

	const inPlace = (id: PlaceId): readonly Part[] => {
		const all = parts.filter((part) => placeOf(part)?.id === id);
		const own = all.filter((part) => isOf(part, folder));

		return own.length > 0 ? own : all;
	};

	const marked = around(inPlace(picked));

	return (
		<div className={styles["pageSection"]} data-workbench-page="">
			<div className={styles["testPi"]}>
				{isOpen && screen !== undefined ? (
					<>
						<div className={styles["tools"]}>
							<fieldset className={styles["tabs"]}>
								{(["use", "point"] as const).map((each) => (
									<button
										aria-pressed={mode === each}
										key={each}
										onClick={() => {
											setMode(each);
											setPointed(undefined);
										}}
										type="button"
									>
										{t(each === "use" ? "usePage" : "pointAt")}
									</button>
								))}
							</fieldset>
							<Quiet>{t("pretend")}</Quiet>
							{large}
						</div>
						<ScreenPicture
							isPending={pending}
							label={marked === undefined || mode === "use" ? undefined : t(`place${picked}`)}
							marked={mode === "use" ? undefined : marked}
							mode={mode}
							onPoint={setPointed}
							onPress={(x, y) => {
								look({ do: "press", x, y });
							}}
							pointed={pointed}
							screen={screen}
						/>
						{pointed === undefined ? null : <AboutPart acts={acts} folder={folder} name={name} part={pointed} />}
						{mode === "use" ? (
							<Typing
								isBusy={pending}
								refresh={() => {
									look();
								}}
								send={(text) => {
									look({ do: "type", text });
								}}
							/>
						) : null}
					</>
				) : (
					<>
						<Doing acts={acts} live={live} what="try" />
						{live.doing?.what === "try" || pending ? null : (
							<div className={styles["head"]}>
								<Quiet>{t("pageEmpty")}</Quiet>
								<div>
									<RunButton acts={acts} hierarchy="primary" live={live} run={{ what: "try" }}>
										{t("tryIt")}
									</RunButton>
								</div>
							</div>
						)}
					</>
				)}
				{error === undefined ? null : <Quiet>{error}</Quiet>}
			</div>
			<div className={styles["places"]}>
				<header className={styles["head"]}>
					<h2>{t("whereGo")}</h2>
					<Quiet>{t("whereAbout")}</Quiet>
				</header>
				<ul className={styles["placeList"]}>
					{PLACES.map(({ id }) => (
						<li key={id}>
							<button
								aria-pressed={id === picked}
								data-workbench-place={id}
								onClick={() => {
									setPicked(id);
									setPointed(undefined);
								}}
								type="button"
							>
								<span className={styles["words"]}>
									<b>{t(`place${id}`)}</b>
									<Quiet>{t(`place${id}About`)}</Quiet>
								</span>
								<Quiet>{t(mine.some((part) => placeOf(part)?.id === id) ? "yours" : whenFree(id))}</Quiet>
							</button>
						</li>
					))}
				</ul>
				{place === undefined ? null : (
					<section className={styles["placeCode"]}>
						<b>{t(`place${place.id}`)}</b>
						<Quiet>{t(`place${place.id}Code`)}</Quiet>
						<pre className={styles["code"]}>{place.code}</pre>
					</section>
				)}
			</div>
		</div>
	);
}

/** Pi Roam puts its own icons at the sidebar's foot, so a plugin can only replace them. */
const whenFree = (id: PlaceId): "replace" | "free" => (id === "Foot" ? "replace" : "free");

interface ScreenPictureProps {
	readonly screen: Screen;
	readonly mode: Mode;
	readonly isPending: boolean;
	readonly marked: Rect | undefined;
	readonly label: string | undefined;
	readonly pointed: Part | undefined;
	readonly onPoint: (part: Part | undefined) => void;
	readonly onPress: (x: number, y: number) => void;
}

function ScreenPicture(props: ScreenPictureProps): ReactNode {
	const t = useWords();
	const { screen, mode, isPending, marked, label, pointed, onPoint, onPress } = props;
	const [hovered, setHovered] = useState<Part>();
	const shown = pointed ?? hovered;

	const spot = ({ clientX, clientY, currentTarget }: MouseEvent): { readonly x: number; readonly y: number } => {
		const room = currentTarget.getBoundingClientRect();

		return {
			x: Math.round(((clientX - room.x) / room.width) * screen.width),
			y: Math.round(((clientY - room.y) / room.height) * screen.height),
		};
	};

	return (
		<div
			aria-busy={isPending}
			className={styles["screen"]}
			style={{ aspectRatio: `${String(screen.width)} / ${String(screen.height)}` }}
		>
			<img alt="" src={`data:image/webp;base64,${screen.image}`} />
			{marked === undefined ? null : (
				<span
					className={styles["marked"]}
					data-inside={marked.y < LABEL}
					data-workbench-marked=""
					style={boxOf(marked, screen)}
				>
					<i>{label}</i>
				</span>
			)}
			{shown === undefined || mode === "use" ? null : (
				<span className={styles["pointed"]} style={boxOf(shown, screen)} />
			)}
			<button
				aria-label={t("testPiPicture")}
				data-mode={mode}
				data-workbench-screen=""
				onClick={(event) => {
					const { x, y } = spot(event);

					if (mode === "use") {
						onPress(x, y);
					} else {
						onPoint(partAt(screen.parts, x, y));
					}
				}}
				onMouseLeave={() => {
					setHovered(undefined);
				}}
				onMouseMove={(event) => {
					const { x, y } = spot(event);
					setHovered(mode === "use" ? undefined : partAt(screen.parts, x, y));
				}}
				type="button"
			/>
		</div>
	);
}

/** The smallest part there. */
const partAt = (parts: readonly Part[], x: number, y: number): Part | undefined =>
	parts
		.filter((part) => x >= part.x && y >= part.y && x < part.x + part.width && y < part.y + part.height)
		.toSorted((a, b) => a.width * a.height - b.width * b.height)[0];

function boxOf({ x, y, width, height }: Rect, screen: Screen) {
	const share = (length: number, whole: number): string => `${String((100 * length) / whole)}%`;

	return {
		insetInlineStart: share(x, screen.width),
		insetBlockStart: share(y, screen.height),
		inlineSize: share(width, screen.width),
		blockSize: share(height, screen.height),
	};
}

interface AboutPartProps extends Pick<SectionProps, "acts"> {
	readonly part: Part;
	readonly folder: string;
	readonly name: string;
}

function AboutPart({ part, folder, name, acts }: AboutPartProps): ReactNode {
	const t = useWords();
	const { plugin, text, file, line, by } = part;
	const isMine = isOf(part, folder);
	const drawer = plugin.split("/").at(-1) ?? plugin;
	const other = plugin.includes(ROAM) ? t("roamItself", drawer) : drawer;
	const words = text.trim().replaceAll(/\s+/g, " ");
	const short = words.length > TEXT_MAX ? `${words.slice(0, TEXT_MAX)}…` : words;
	const title = short === "" ? t("aPart") : short;
	const at = `${file}:${String(line)}`;
	const call = placeOf(part)?.call;

	return (
		<section className={styles["about"]} data-workbench-part="">
			<b>{title}</b>
			<dl>
				<dt>{t("drawnBy")}</dt>
				<dd>{isMine ? name : other}</dd>
				<dt>{t("inFile")}</dt>
				<dd>
					<Place at={at} folder={plugin} />
				</dd>
				{isMine && call !== undefined ? (
					<>
						<dt>{t("putBy")}</dt>
						<dd>
							<code>{call}</code> {by === undefined ? null : <Quiet>{by}</Quiet>}
						</dd>
					</>
				) : null}
			</dl>
			{isMine && acts.run !== undefined ? (
				<div className={styles["links"]}>
					<button
						className={styles["link"]}
						data-workbench-change=""
						onClick={() => {
							acts.say(t("sayChange", folder, title, at));
						}}
						type="button"
					>
						{t("askChange")}
					</button>
					<Place at={at} folder={folder} label={t("openFile")} />
				</div>
			) : null}
		</section>
	);
}

interface TypingProps {
	readonly isBusy: boolean;
	readonly send: (text: string) => void;
	readonly refresh: () => void;
}

function Typing({ isBusy, send, refresh }: TypingProps): ReactNode {
	const t = useWords();
	const [text, setText] = useState("");

	return (
		<form
			className={styles["typing"]}
			onSubmit={(event) => {
				event.preventDefault();
				send(text);
				setText("");
			}}
		>
			<Input
				aria-label={t("typeHere")}
				maxLength={1000}
				onValueChange={setText}
				placeholder={t("typeHere")}
				value={text}
			/>
			<Button disabled={isBusy || text === ""} hierarchy="secondary" type="submit">
				{t("send")}
			</Button>
			<Button hierarchy="tertiary" onClick={refresh} pending={isBusy} type="button">
				{t("refresh")}
			</Button>
		</form>
	);
}
