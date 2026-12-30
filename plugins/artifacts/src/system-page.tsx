// A design system as people read it: what its values are for, its parts in every state, its rules and good screens. In
// an artifact its choices can be tried, which changes what is drawn there at once.

import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, type ThingViewProps, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { SystemKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { type HeldLook, type LookPageProps, type OtherSchemeProps, useLook } from "../share/drawing.tsx";
import { hasOther, schemeOf } from "../share/dress.ts";
import type { Style, System, Token } from "../share/looks.ts";
import { valuesOf } from "./dress.ts";
import { KeepLook } from "./keep-look.tsx";
import { PieceFrame } from "./piece-frame.tsx";
import styles from "./system-page.module.css";

const SHOWN_HIGH = 200;

const STATES = `<style>.system-states{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px 12px;align-items:start;padding:3px}
.system-states>*{min-width:0}.system-states[data-wide]{grid-template-columns:1fr}
.system-label{margin-bottom:5px;opacity:.68;font:13px/1.4 system-ui,sans-serif}</style>`;

type Part = System["parts"][number];

/** An artifact's look, as a page of it. */
export function LookPage({ workspace, artifact, isOther = false }: LookPageProps): ReactNode {
	const held = useLook(workspace, artifact);

	return held === undefined ? null : <OfArtifact held={held} isOther={isOther} workspace={workspace} />;
}

function OfArtifact({
	held,
	workspace,
	isOther,
}: {
	readonly held: HeldLook;
	readonly workspace: WorkspaceId;
	readonly isOther: boolean;
}): ReactNode {
	const { style } = held.data;
	const action = useAction(held);
	const edit = held.can.edit;

	const onTry =
		edit === undefined
			? undefined
			: (name: string, value: string): void => {
					const own = style.look?.tokens.find((token) => token.name === name)?.value;
					const others = style.tuned.filter((each) => each.name !== name);
					const tuned = value === own ? others : [...others, { name, value }];
					void action.run(async (context) => edit.restyle({ tuned }, context));
				};

	return (
		<SystemPage isOther={isOther} keep={<KeepLook held={held} session={workspace} />} onTry={onTry} style={style} />
	);
}

export function OtherScheme({ style, isOther, onChange }: OtherSchemeProps): ReactNode {
	const { t } = useMessages(messages);

	return !hasOther(style) ? null : (
		<Button
			aria-pressed={isOther}
			className={styles["toggle"]}
			hierarchy="secondary"
			onClick={() => {
				onChange(!isOther);
			}}
		>
			{t(schemeOf(style, true))}
		</Button>
	);
}

const NOTHING_TRIED: Style["tuned"] = [];

/** A design system in a tab of its own. */
export function SystemTab({ held, thing }: ThingViewProps<typeof SystemKind, readonly ["name", "system"]>): ReactNode {
	const { name, system } = held.data;
	const style: Style = { from: { kind: "system", system: thing }, name, look: system, tuned: NOTHING_TRIED };

	return <SystemPage isOther={false} style={style} />;
}

function SystemPage({
	style,
	isOther,
	onTry,
	keep,
}: {
	readonly style: Style;
	readonly isOther: boolean;
	readonly onTry?: ((name: string, value: string) => void) | undefined;
	readonly keep?: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const { look, tuned, from } = style;

	if (look === null) {
		return null;
	}

	const of = (kind: Token["kind"]): Token[] => look.tokens.filter((token) => token.kind === kind);
	const values = new Map(valuesOf(style, schemeOf(style, isOther)).map(({ name, value }) => [name, value]));
	const colours = of("colour").filter(({ about }) => about !== undefined);
	const chosen = look.tokens.filter(({ choices }) => choices !== undefined);
	const rules = (kind: System["rules"][number]["kind"]) => look.rules.filter((rule) => rule.kind === kind);
	const shown = { style, isOther };

	return (
		<div className={styles["page"]} data-system="">
			<div className={styles["columns"]}>
				<div className={styles["column"]}>
					<header>
						<h2 className={styles["name"]}>{from.kind === "starter" ? t(STARTER[from.starter]) : style.name}</h2>
						<p>{look.about}</p>
						{from.kind === "starter" ? <p className={styles["quiet"]}>{t("comesWithPi")}</p> : null}
						{tuned.length > 0 ? <p className={styles["quiet"]}>{t("triedHere")}</p> : null}
						{keep}
					</header>
					{chosen
						.filter(({ kind }) => kind === "colour")
						.map((token) => (
							<section key={token.name}>
								<h3>{t("choose", token.label)}</h3>
								<Choices
									isDark={schemeOf(style, isOther) === "dark"}
									onTry={onTry}
									token={token}
									tuned={tuned}
								/>
							</section>
						))}
					{colours.length === 0 ? null : (
						<section>
							<h3>{t("coloursFor")}</h3>
							<PieceFrame {...shown} html={coloursHtml(colours)} title={t("coloursFor")} />
						</section>
					)}
					{of("type").length + of("font").length === 0 ? null : (
						<section>
							<h3>{t("type")}</h3>
							<PieceFrame {...shown} html={typeHtml(of("type"), of("font"), values)} title={t("type")} />
						</section>
					)}
					{of("space").length + of("corner").length === 0 ? null : (
						<section>
							<h3>{t("spaceAndCorners")}</h3>
							<PieceFrame {...shown} html={spaceHtml(of("space"))} title={t("spaceAndCorners")} />
							{chosen
								.filter(({ kind }) => kind !== "colour")
								.map((token) => (
									<Choices isDark={false} key={token.name} onTry={onTry} token={token} tuned={tuned} />
								))}
						</section>
					)}
					<Rules rules={rules("words")} title={t("words")} />
				</div>
				<div className={styles["column"]}>
					{look.parts.map((part) => (
						<section key={part.name}>
							<h3>{part.name}</h3>
							{part.states.length === 0 ? null : (
								<PieceFrame {...shown} html={statesHtml(part)} title={part.name} />
							)}
							{part.about === undefined ? null : <About text={part.about} />}
						</section>
					))}
					<Rules rules={rules("always")} title={t("always")} />
					<Rules rules={rules("never")} title={t("never")} />
					{look.screens.length === 0 ? null : (
						<section>
							<h3>{t("goodScreens")}</h3>
							<div className={styles["screens"]}>
								{look.screens.map(({ title, html, width, height }) => (
									<figure key={title}>
										<PieceFrame
											{...shown}
											html={html}
											k={SHOWN_HIGH / height}
											size={{ w: width, h: height }}
											title={title}
										/>
										<figcaption>{title}</figcaption>
									</figure>
								))}
							</div>
						</section>
					)}
				</div>
			</div>
		</div>
	);
}

const STARTER = {
	work: "starterWork",
	phone: "starterPhone",
	site: "starterSite",
	console: "starterConsole",
} as const;

function Choices({
	token: { name, value: own, dark, kind, choices = [] },
	tuned,
	isDark,
	onTry,
}: {
	readonly token: Token;
	readonly tuned: Style["tuned"];
	readonly isDark: boolean;
	readonly onTry: ((name: string, value: string) => void) | undefined;
}): ReactNode {
	const now = tuned.find((each) => each.name === name)?.value ?? own;
	const all = choices.some(({ value }) => value === now) ? choices : [...choices, { label: now, value: now, dark }];

	return (
		<div className={styles["choices"]}>
			{all.map((choice) => (
				<button
					aria-pressed={choice.value === now}
					disabled={onTry === undefined}
					key={choice.value}
					onClick={() => {
						onTry?.(name, choice.value);
					}}
					type="button"
				>
					{kind === "colour" ? (
						<span
							className={styles["swatch"]}
							style={{ background: isDark ? (choice.dark ?? choice.value) : choice.value }}
						/>
					) : null}
					{choice.label}
					{choice.value === now ? <CheckIcon /> : null}
				</button>
			))}
		</div>
	);
}

/** Words with `code` in them. */
function About({ text }: { readonly text: string }): ReactNode {
	return (
		<p className={styles["about"]}>
			{text.split("`").map((piece, at) => {
				const key = `${String(at)} ${piece}`;

				return at % 2 === 1 ? <code key={key}>{piece}</code> : <span key={key}>{piece}</span>;
			})}
		</p>
	);
}

function Rules({ title, rules }: { readonly title: string; readonly rules: System["rules"] }): ReactNode {
	return rules.length === 0 ? null : (
		<section>
			<h3>{title}</h3>
			<ul>
				{rules.map(({ text }) => (
					<li key={text}>{text}</li>
				))}
			</ul>
		</section>
	);
}

const escaped = (text: string): string =>
	text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

function statesHtml({ states }: Part): string {
	const isWide = states.some(({ html }) => /<table|<section/u.test(html));

	return `${STATES}<div class="system-states"${isWide ? " data-wide" : ""}>${states
		.map(({ label, html }) => `<div><div class="system-label">${escaped(label)}</div>${html}</div>`)
		.join("")}</div>`;
}

const coloursHtml = (tokens: readonly Token[]): string =>
	`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px 16px;padding:1px;font-size:15px;line-height:1.35">${tokens
		.map(
			({ name, label, about = "" }) =>
				`<div style="display:flex;gap:10px"><span style="flex:none;width:32px;height:32px;border-radius:3px;background:var(--${name});box-shadow:inset 0 0 0 1px rgb(128 128 128/.35)"></span><span><b style="font-weight:600">${escaped(label)}</b><br><span style="opacity:.72">${escaped(about)}</span></span></div>`,
		)
		.join("")}</div>`;

function typeHtml(sizes: readonly Token[], fonts: readonly Token[], values: ReadonlyMap<string, string>): string {
	const font = ({ name }: Token): string => values.get(name) ?? "inherit";
	const large = [...sizes].toSorted((a, b) => pixels(values, b) - pixels(values, a));
	const headline = fonts.find(({ name }) => /display|head|title/u.test(name)) ?? fonts[0];

	return `<div style="display:flex;flex-direction:column;gap:10px;overflow:hidden">${large
		.map((token, at) => {
			const family = at < 2 && headline !== undefined ? `font-family:${escaped(font(headline))};` : "";
			const weight = at < 3 ? "600" : "400";

			return `<div style="display:flex;align-items:baseline;gap:12px;white-space:nowrap"><span style="${family}font-size:min(var(--${token.name}),44px);font-weight:${weight};line-height:1.2">${escaped(token.label)}</span><span style="opacity:.62;font-size:13px">${escaped(values.get(token.name) ?? "")}</span></div>`;
		})
		.join("")}<div style="opacity:.72;font-size:14px;margin-top:4px">${fonts
		.map((token) => `${escaped(token.label)}: ${escaped(font(token).split(",")[0]?.replaceAll('"', "") ?? "")}`)
		.join(". ")}</div></div>`;
}

const pixels = (values: ReadonlyMap<string, string>, { name }: Token): number =>
	Number.parseFloat(values.get(name) ?? "0") || 0;

const spaceHtml = (tokens: readonly Token[]): string =>
	`<div style="display:flex;align-items:flex-end;gap:14px;font-size:13px;text-align:center">${tokens
		.slice(0, 8)
		.map(
			({ name, value }) =>
				`<div><div style="width:var(--${name});height:var(--${name});margin:0 auto 5px;background:var(--main,currentColor)"></div>${escaped(value.replace(/px$/u, ""))}</div>`,
		)
		.join("")}</div>`;
