import { type JSX, useMemo } from "react";
import { type Connection, repoWords } from "./connections.ts";
import { layoutMap, NODE } from "./map-layout.ts";
import styles from "./places.module.css";

/** Repos as boxes and connections as lines, left to right; picking a repo marks its lines. */
export function RepoMap({
	repos,
	connections,
	selected,
	onSelect,
}: {
	readonly repos: readonly string[];
	readonly connections: readonly Connection[];
	readonly selected: string | undefined;
	readonly onSelect: (repo: string) => void;
}): JSX.Element {
	const { width, height, nodes, edges } = useMemo(() => layoutMap(repos, connections), [repos, connections]);
	const across = (x: number): string => `${String((x / width) * 100)}%`;

	return (
		<div className={styles["mapFrame"]}>
			<div className={styles["map"]} style={{ blockSize: height, minInlineSize: width }}>
				<svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${String(width)} ${String(height)}`}>
					{edges.map(({ connection: { from, to, kind }, path }) => (
						<path key={`${from} ${kind} ${to}`} d={path} data-on={from === selected || to === selected} />
					))}
				</svg>
				{[...nodes].map(([repo, { x, y }]) => (
					<button
						key={repo}
						aria-pressed={repo === selected}
						className={styles["node"]}
						style={{
							insetInlineStart: across(x),
							insetBlockStart: y,
							inlineSize: across(NODE.width),
							blockSize: NODE.height,
						}}
						title={repo}
						type="button"
						onClick={() => {
							onSelect(repo);
						}}
					>
						{repoWords(repo).name}
					</button>
				))}
			</div>
		</div>
	);
}
