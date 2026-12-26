import type { JSX, ReactNode } from "react";
import type { MapLayout } from "./map-layout.ts";
import styles from "./places.module.css";

type Edge = Parameters<typeof isOn>[0];

/** Boxes, the frames around them and the lines between; picking a box marks its lines. */
export function LinkMap<E extends Edge & { readonly dashed?: boolean; readonly count?: number }>({
	layout: { width, height, nodeWidth, nodeHeight, nodes, frames, edges },
	node,
	frame,
	selected,
	onSelect,
}: {
	readonly layout: MapLayout<E>;
	readonly node: (id: string) => { readonly title: string; readonly body: ReactNode };
	readonly frame: (id: string) => ReactNode;
	readonly selected: string | undefined;
	readonly onSelect: (id: string) => void;
}): JSX.Element {
	const across = (x: number): string => `${String((x / width) * 100)}%`;

	return (
		<div className={styles["map"]} style={{ blockSize: height, minInlineSize: width, maxInlineSize: width * 1.5 }}>
			{frames.map(({ id, x, y, width: wide, height: high }) => (
				<div
					key={`${id} ${String(x)}`}
					className={styles["frame"]}
					style={{ insetInlineStart: across(x), insetBlockStart: y, inlineSize: across(wide), blockSize: high }}
				>
					<div className={styles["frameName"]}>{frame(id)}</div>
				</div>
			))}
			<svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${String(width)} ${String(height)}`}>
				{edges.map(({ edge, path }) => (
					<path key={path} d={path} data-dashed={edge.dashed === true} data-on={isOn(edge, selected)} />
				))}
			</svg>
			{edges.flatMap(({ edge, path, heads }) =>
				heads.map(({ x, y, back }) => (
					<span
						key={`${path} ${String(back)}`}
						aria-hidden="true"
						className={styles["head"]}
						data-back={back}
						data-on={isOn(edge, selected)}
						style={{ insetInlineStart: across(x), insetBlockStart: y }}
					/>
				)),
			)}
			{edges.map(
				({ edge, path, middle }) =>
					edge.count !== undefined && (
						<span
							key={path}
							aria-hidden="true"
							className={styles["count"]}
							style={{ insetInlineStart: across(middle.x), insetBlockStart: middle.y }}
						>
							{edge.count}
						</span>
					),
			)}
			{[...nodes].map(([id, { x, y }]) => {
				const { title, body } = node(id);

				return (
					<button
						key={id}
						aria-pressed={id === selected}
						className={styles["node"]}
						style={{
							insetInlineStart: across(x),
							insetBlockStart: y,
							inlineSize: across(nodeWidth),
							blockSize: nodeHeight,
						}}
						title={title}
						type="button"
						onClick={() => {
							onSelect(id);
						}}
					>
						{body}
					</button>
				);
			})}
		</div>
	);
}

function isOn(edge: { readonly from: string; readonly to: string }, selected: string | undefined): boolean {
	return edge.from === selected || edge.to === selected;
}
