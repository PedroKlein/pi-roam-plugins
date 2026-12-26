// The page's providers, in the order they are tried: how each is, and what a person does with it most.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { KeepIcon, type useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { DragEvent, KeyboardEvent, ReactNode } from "react";
import { messages } from "../messages.ts";
import { type ListProps, Mark, type State } from "./list.tsx";
import styles from "./page.module.css";
import { queue } from "./setup.ts";

/** What the page drags a provider as. */
const DRAGGED = "application/x-pedroklein-gateway-provider";

const CAUSES = { limit: "becauseLimit", transient: "becauseTransient", hand: "becauseHand" } as const;

interface Props extends ListProps {
	readonly action: ReturnType<typeof useAction>;
}

export function ProviderList({ setup, ...shared }: Props): ReactNode {
	const { t } = useMessages(messages);

	return setup.providers.length === 0 ? null : (
		<>
			<p className={styles["note"]}>{t("orderHint")}</p>
			{setup.providers.map(({ provider }, position) => (
				<Provider key={provider} position={position} provider={provider} setup={setup} {...shared} />
			))}
		</>
	);
}

interface ProviderProps extends Props {
	readonly provider: ProviderId;
	readonly position: number;
}

function Provider({ provider, position, setup, rests, now, names, configure, onOpen, action }: ProviderProps) {
	const { t } = useMessages(messages);
	const name = names.provider(provider);
	const pinned = setup.pinned === provider;
	const rest = rests.find((row) => row.provider === provider);
	const aliases = setup.aliases.filter(({ models }) => models.some((cell) => cell.provider === provider)).length;

	const state = (): State => {
		if (rest !== undefined) {
			return { tone: "resting", text: t("restingUntil", rest.until) };
		}

		if (queue(setup, rests, now)[0] === provider) {
			return { tone: "live", text: t(pinned ? "pinnedFirst" : "goesFirst") };
		}

		return { tone: "quiet", text: t(setup.providers[position]?.reserve === true ? "onlyPinned" : "ready") };
	};

	const why = () => {
		if (rest === undefined) {
			return null;
		}

		return rest.cause === "hand" ? t("becauseHand") : `${t(CAUSES[rest.cause])}: ${rest.reason}`;
	};

	const move = (moved: ProviderId, to: number) => {
		if (configure !== undefined && to >= 0 && to < setup.providers.length) {
			void action.run(async (ctx) => configure.setProvider({ provider: moved, position: to }, ctx));
		}
	};

	const onKeyDown = (event: KeyboardEvent) => {
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];

		if (step !== undefined) {
			event.preventDefault();
			move(provider, position + step);
		}
	};

	const accept = (event: DragEvent) => {
		if (event.dataTransfer.types.includes(DRAGGED)) {
			event.preventDefault();
		}
	};

	const drop = (event: DragEvent) => {
		const moved = event.dataTransfer.getData(DRAGGED) as ProviderId;

		if (moved !== "" && moved !== provider) {
			event.preventDefault();
			move(moved, position);
		}
	};

	return (
		<section
			aria-label={name}
			className={styles["row"]}
			data-gateway-provider={name}
			onDragOver={accept}
			onDrop={drop}
		>
			{configure === undefined ? null : (
				<IconButton
					aria-label={t("moveName", name)}
					className={styles["grip"]}
					data-gateway-grip={name}
					draggable
					onDragStart={(event) => {
						event.dataTransfer.setData(DRAGGED, provider);
						event.dataTransfer.effectAllowed = "move";
					}}
					onKeyDown={onKeyDown}
				>
					<svg aria-hidden="true" fill="currentColor" height="16" viewBox="0 0 16 16" width="16">
						{[4, 8, 12].map((y) => (
							<path d={`M5 ${String(y - 1)}h2v2H5zM9 ${String(y - 1)}h2v2H9z`} key={y} />
						))}
					</svg>
				</IconButton>
			)}
			<span className={styles["place"]}>{position + 1}</span>
			{configure === undefined ? (
				<strong className={styles["who"]}>{name}</strong>
			) : (
				<button
					className={styles["who"]}
					data-gateway-open={name}
					onClick={() => {
						onOpen({ kind: "provider", provider });
					}}
					type="button"
				>
					{name}
				</button>
			)}
			<span className={styles["how"]}>
				<Mark state={state()} />
				<span className={styles["why"]}>{why()}</span>
			</span>
			<span className={styles["used"]}>{t("usedBy", aliases)}</span>
			{configure === undefined ? null : (
				<>
					<Button
						className={styles["rest"]}
						data-gateway-rest={name}
						density="compact"
						disabled={action.pending}
						hierarchy="tertiary"
						onClick={() =>
							void action.run(async (ctx) =>
								rest === undefined ? configure.rest({ provider }, ctx) : configure.wake({ provider }, ctx),
							)
						}
					>
						{t(rest === undefined ? "restIt" : "wake")}
					</Button>
					<IconButton
						aria-label={t("pinName", name)}
						aria-pressed={pinned}
						className={styles["pin"]}
						data-gateway-pin={name}
						disabled={action.pending}
						onClick={() =>
							void action.run(async (ctx) => configure.pin({ provider: pinned ? null : provider }, ctx))
						}
						semantic={pinned ? "information" : "neutral"}
					>
						<KeepIcon />
					</IconButton>
				</>
			)}
		</section>
	);
}
