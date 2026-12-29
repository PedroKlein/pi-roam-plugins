// The browser's own controls over its picture: its tabs, its history, its address, a window of its own and its window's size.
import { Button, IconButton, Input, Menu } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CheckIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	CloseSmallIcon,
	ExpandMoreIcon,
	OpenInNewIcon,
	RefreshIcon,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import type { Act, TabRow } from "../contract.ts";
import { messages } from "../messages.ts";
import { SIZE_NAMES, SIZES, type SizeName } from "./sizes.ts";
import styles from "./toolbar.module.css";

type OnAct = (act: Static<typeof Act>) => void;

const BLANK = "about:blank";

/** The browser's tabs; the person switches, opens and closes them unless `disabled`. */
export function TabStrip({
	tabs,
	disabled,
	onAct,
}: {
	readonly tabs: readonly Static<typeof TabRow>[];
	readonly disabled: boolean;
	readonly onAct: OnAct;
}): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<nav aria-label={t("tabs")} className={styles["tabs"]}>
			{tabs.map(({ tab, title, url, active }) => {
				const name = title === "" || title === BLANK ? t("newTab") : title;

				return (
					<div className={styles["tab"]} data-active={active ? "" : undefined} data-browser-tab={tab} key={tab}>
						<button
							aria-pressed={active}
							className={styles["tabName"]}
							disabled={disabled || active}
							onClick={() => {
								onAct({ action: "switchTab", tab });
							}}
							title={url}
							type="button"
						>
							{name}
						</button>
						{active ? (
							<IconButton
								aria-label={t("closeTab", name)}
								disabled={disabled}
								onClick={() => {
									onAct({ action: "closeTab", tab });
								}}
							>
								<CloseSmallIcon />
							</IconButton>
						) : null}
					</div>
				);
			})}
			<IconButton
				aria-label={t("newTab")}
				disabled={disabled}
				onClick={() => {
					onAct({ action: "newTab" });
				}}
			>
				<AddIcon />
			</IconButton>
		</nav>
	);
}

/** Back, forward, reload, the address of the page at `url` and a window of its own, usable unless `disabled`. */
export function NavRow({
	url,
	disabled,
	onAct,
	children,
}: {
	readonly url: string;
	readonly disabled: boolean;
	readonly onAct: OnAct;
	readonly children?: JSX.Element | null;
}): JSX.Element {
	const { t } = useMessages(messages);

	const button = (action: "back" | "forward" | "reload", icon: JSX.Element) => (
		<IconButton
			aria-label={t(action)}
			density="default"
			disabled={disabled}
			onClick={() => {
				onAct({ action });
			}}
		>
			{icon}
		</IconButton>
	);

	return (
		<div className={styles["nav"]} data-driving={disabled ? undefined : ""}>
			{button("back", <ChevronLeftIcon />)}
			{button("forward", <ChevronRightIcon />)}
			{button("reload", <RefreshIcon />)}
			<Address key={url} onOpen={onAct} readOnly={disabled} url={url} />
			<IconButton
				aria-label={t("openWindow")}
				data-browser-window=""
				density="default"
				disabled={disabled}
				onClick={() => {
					onAct({ action: "window" });
				}}
				title={t("openWindowHint")}
			>
				<OpenInNewIcon />
			</IconButton>
			{children}
		</div>
	);
}

/** An address to open; `label` gives it a button beside it. */
export function Address({
	url,
	readOnly = false,
	disabled = false,
	label,
	onOpen,
}: {
	readonly url: string;
	readonly readOnly?: boolean;
	readonly disabled?: boolean;
	readonly label?: string;
	readonly onOpen: OnAct;
}): JSX.Element {
	const { t } = useMessages(messages);
	const [text, setText] = useState(url === BLANK ? "" : url.replace(/^https?:\/\//, "").replace(/\/$/, ""));

	return (
		<form
			className={styles["address"]}
			onSubmit={(event) => {
				event.preventDefault();

				if (!readOnly && text.trim() !== "") {
					onOpen({ action: "open", url: text });
				}
			}}
		>
			<Input
				aria-label={t("address")}
				autoCapitalize="off"
				autoCorrect="off"
				inputMode="url"
				onFocus={(event) => {
					event.currentTarget.select();
				}}
				onValueChange={setText}
				placeholder={t("address")}
				readOnly={readOnly}
				spellCheck={false}
				title={url}
				value={text}
			/>
			{label === undefined ? null : (
				<Button density="compact" disabled={disabled || text.trim() === ""} type="submit">
					{label}
				</Button>
			)}
		</form>
	);
}

/** The window's size, to choose. */
export function SizeMenu({
	size,
	disabled,
	onSize,
}: {
	readonly size: SizeName;
	readonly disabled: boolean;
	readonly onSize: (size: SizeName) => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const popup = usePopup();

	return (
		<Menu.Root onOpenChange={popup.onOpenChange} open={popup.open}>
			<Menu.Trigger
				render={
					<Button
						aria-label={`${t("windowSize")}: ${t("size", size, SIZES[size].width)}`}
						className={styles["size"]}
						density="compact"
						disabled={disabled}
						hierarchy="tertiary"
					/>
				}
			>
				{t("size", size, SIZES[size].width)}
				<ExpandMoreIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup>
						{SIZE_NAMES.map((name) => (
							<Menu.Item
								key={name}
								onClick={() => {
									onSize(name);
								}}
							>
								<span className={styles["check"]}>{name === size ? <CheckIcon /> : null}</span>
								{t("size", name, SIZES[name].width)}
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
