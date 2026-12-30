// Draws every `data-chart` of a screen as a clean chart, so that nobody has to write one's coordinates. It runs in the
// screen's frame: its own text goes there, so it uses nothing from outside itself.

/** Draws the charts on the page: `<div class="chart" data-chart="line" data-series="4,8,6;3,5,4" data-labels="Mon,Tue,Wed">`. */
export function drawCharts(): void {
	const W = 640;
	const colour = (at: number): string => `var(--chart-${String((at % 4) + 1)},currentColor)`;

	const short = (value: number): string =>
		Math.abs(value) >= 10_000 ? `${String(Math.round(value / 100) / 10)}k` : String(Math.round(value * 100) / 100);

	const stepFor = (most: number): number => {
		const raw = most / 4 || 1;
		const size = 10 ** Math.floor(Math.log10(raw));

		return ([1, 2, 2.5, 5, 10].find((each) => each * size >= raw) ?? 10) * size;
	};

	for (const element of document.querySelectorAll<HTMLElement>("[data-chart]")) {
		const { chart = "line", series = "", labels = "", unit = "" } = element.dataset;
		const rows = series.split(";").map((row) => row.split(",").map(Number));
		const names = labels === "" ? [] : labels.split(",");
		const { width, height } = element.getBoundingClientRect();
		const w = Math.max(40, width || W);
		const h = Math.max(20, height || 200);
		const isSpark = chart === "spark";
		const widest = Number(getComputedStyle(element).getPropertyValue("--bar")) || 28;
		const count = Math.max(...rows.map(({ length }) => length));
		const most = Math.max(...rows.flat(), 0);
		const least = isSpark ? Math.min(...rows.flat()) : 0;
		const step = stepFor(most);
		const top = isSpark ? most : Math.ceil(most / step) * step || 1;
		const longest = Math.max(...[top, top - step].map((value) => `${short(value)}${unit}`.length));
		const pad = isSpark ? { l: 1, r: 1, t: 3, b: 3 } : { l: Math.max(44, longest * 7 + 14), r: 8, t: 10, b: 26 };
		const y = (value: number): number => pad.t + (1 - (value - least) / (top - least || 1)) * (h - pad.t - pad.b);
		const slot = (w - pad.l - pad.r) / (chart === "bar" ? count : Math.max(1, count - 1));
		const x = (at: number): number => pad.l + slot * (chart === "bar" ? at + 0.5 : at);
		const out: string[] = [];

		if (chart === "donut") {
			const all = rows[0] ?? [];
			const sum = all.reduce((a, b) => a + b, 0) || 1;
			const size = Math.min(w, h);
			const r = size / 2 - 11;
			const round = 2 * Math.PI * r;
			let from = 0;

			for (const [at, value] of all.entries()) {
				const part = (value / sum) * round;

				out.push(
					`<circle cx="${String(w / 2)}" cy="${String(h / 2)}" r="${String(r)}" fill="none" stroke="${colour(at)}" stroke-width="20" stroke-dasharray="${String(Math.max(0, part - 2))} ${String(round)}" stroke-dashoffset="${String(-from)}" transform="rotate(-90 ${String(w / 2)} ${String(h / 2)})"/>`,
				);

				from += part;
			}
		} else {
			if (!isSpark) {
				for (let value = 0; value <= top + step / 2; value += step) {
					out.push(
						`<line x1="${String(pad.l)}" x2="${String(w - pad.r)}" y1="${String(y(value))}" y2="${String(y(value))}" stroke="var(--line,#ddd)"/><text x="${String(pad.l - 10)}" y="${String(y(value) + 4)}" text-anchor="end" fill="currentColor">${short(value)}${unit}</text>`,
					);
				}

				const every = Math.ceil(names.length / Math.max(1, Math.floor((w - pad.l) / 64)));

				const anchorAt = (at: number): string => {
					if (chart === "bar" || (at > 0 && at < names.length - 1)) {
						return "middle";
					}

					return at === 0 ? "start" : "end";
				};

				for (const [at, name] of names.entries()) {
					if (at % every === 0) {
						out.push(
							`<text x="${String(x(at))}" y="${String(h - 6)}" text-anchor="${anchorAt(at)}" fill="currentColor">${name.trim().replaceAll("<", "&lt;")}</text>`,
						);
					}
				}
			}

			for (const [at, row] of rows.entries()) {
				if (chart === "bar") {
					const bar = Math.min(widest, (slot * 0.62) / rows.length);

					for (const [i, value] of row.entries()) {
						const left = x(i) - (bar * rows.length) / 2 + bar * at + (rows.length > 1 ? 1 : 0);
						const wide = bar - (rows.length > 1 ? 2 : 0);
						const high = Math.max(0, y(0) - y(value));
						const r = Math.min(3, wide / 2, high);

						out.push(
							`<path d="M${String(left)} ${String(y(0))}v${String(r - high)}q0 ${String(-r)} ${String(r)} ${String(-r)}h${String(wide - 2 * r)}q${String(r)} 0 ${String(r)} ${String(r)}v${String(high - r)}z" fill="${colour(at)}"/>`,
						);
					}

					continue;
				}

				const line = row.map((value, i) => `${i === 0 ? "M" : "L"}${String(x(i))} ${String(y(value))}`).join("");

				if (chart === "area" || (isSpark && at === 0)) {
					out.push(
						`<path d="${line}L${String(x(row.length - 1))} ${String(h - pad.b)}L${String(x(0))} ${String(h - pad.b)}Z" fill="${colour(at)}" opacity=".1"/>`,
					);
				}

				out.push(
					`<path d="${line}" fill="none" stroke="${colour(at)}" stroke-width="${at === 0 ? "2" : "1.6"}" stroke-linejoin="round" stroke-linecap="round"/>`,
				);
			}
		}

		element.innerHTML = `<svg viewBox="0 0 ${String(w)} ${String(h)}" aria-hidden="true">${out.join("")}</svg>`;
	}
}
