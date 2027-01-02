export interface Beat {
	/** What happens, said under the window and to a screen reader. */
	readonly say: string;
	readonly play: (stage: Stage) => Promise<void>;
	/** How long it stays before the next beat, 900 ms if left out. */
	readonly hold?: number;
}

export interface Scene {
	/** The window as it starts, as HTML. */
	readonly start: string;
	readonly beats: readonly [Beat, ...Beat[]];
	/** The beat shown as a still picture to people who turned motion off, counted from 0. */
	readonly still: number;
}

/** What a beat does things with. Selectors count inside the window. */
export interface Stage {
	readonly find: (selector: string) => HTMLElement;
	readonly wait: (ms: number) => Promise<void>;
	/** Adds `html` at the end of `selector`, sliding in. */
	readonly add: (selector: string, html: string) => void;
	/** Puts `html` in place of what is in `selector`. */
	readonly fill: (selector: string, html: string) => void;
	/** Puts `html` in place of `selector` itself. */
	readonly swap: (selector: string, html: string) => void;
	readonly remove: (selector: string) => void;
	readonly mark: (selector: string, name: string, isOn?: boolean) => void;
	/** Moves the pointer to `selector` and clicks. */
	readonly click: (selector: string) => Promise<void>;
	readonly point: (selector: string) => Promise<void>;
	readonly type: (selector: string, text: string) => Promise<void>;
	/** Opens the pane beside the chat with `html`, or closes it. */
	readonly pane: (html: string | undefined) => void;
}

export interface Playing {
	readonly toggle: () => void;
	readonly goTo: (beat: number) => void;
	readonly stop: () => void;
}

export interface Listeners {
	readonly onBeat: (beat: number) => void;
	readonly onPause: (isPaused: boolean) => void;
}

const WIDE = { width: 1000, height: 640 };
const NARROW = { width: 430, height: 560 };
const NARROW_BELOW = 560;
const TICK_MS = 60;
const STOPPED = Symbol("stopped");

/** Plays `scene` in `host` again and again, or shows its still when `isStill`. */
export function play(host: HTMLElement, scene: Scene, isStill: boolean, { onBeat, onPause }: Listeners): Playing {
	host.innerHTML = '<div class="scale"><div class="win"></div><div class="cur"></div></div>';
	const scale = host.querySelector<HTMLElement>(".scale") as HTMLElement;
	const win = scale.querySelector<HTMLElement>(".win") as HTMLElement;
	const pointer = scale.querySelector<HTMLElement>(".cur") as HTMLElement;
	let run = 0;
	let isPaused = false;
	let factor = 1;

	const fit = (): void => {
		const isNarrow = host.clientWidth < NARROW_BELOW;
		const { width, height } = isNarrow ? NARROW : WIDE;
		factor = host.clientWidth / width;
		host.classList.toggle("narrow", isNarrow);
		Object.assign(scale.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${factor})` });
	};

	const sizes = new ResizeObserver(fit);
	sizes.observe(host);
	fit();

	const pause = (next: boolean): void => {
		isPaused = next;
		host.classList.toggle("paused", next);
		onPause(next);
	};

	const stageOf = (id: number, isFast: () => boolean): Stage => {
		const check = (): void => {
			if (id !== run) {
				throw STOPPED;
			}
		};

		const find = (selector: string): HTMLElement => {
			check();
			const found = win.querySelector<HTMLElement>(selector);
			if (found === null) {
				throw new Error(`Nothing in the scene is ${selector}`);
			}
			return found;
		};

		const wait = async (ms: number): Promise<void> => {
			check();
			for (let left = ms; left > 0 && !isFast(); ) {
				await new Promise((resolve) => setTimeout(resolve, Math.min(left, TICK_MS)));
				check();
				left -= isPaused ? 0 : TICK_MS;
			}
		};

		const point = async (selector: string): Promise<void> => {
			const target = find(selector).getBoundingClientRect();
			const origin = scale.getBoundingClientRect();
			const x = (target.left - origin.left) / factor + Math.min((target.width / factor) * 0.6, 90);
			const y = (target.top - origin.top + target.height * 0.55) / factor;
			pointer.style.opacity = isFast() ? "0" : "1";
			pointer.style.transform = `translate(${x}px,${y}px)`;
			await wait(650);
		};

		const stage: Stage = {
			find,
			wait,
			point,
			add: (selector, html) => {
				const parent = find(selector);
				parent.insertAdjacentHTML("beforeend", html);
				parent.lastElementChild?.classList.add("in");
				parent.scrollTop = parent.scrollHeight;
			},
			fill: (selector, html) => {
				find(selector).innerHTML = html;
			},
			swap: (selector, html) => {
				find(selector).outerHTML = html;
			},
			remove: (selector) => {
				find(selector).remove();
			},
			mark: (selector, name, isOn = true) => {
				find(selector).classList.toggle(name, isOn);
			},
			click: async (selector) => {
				await point(selector);
				const target = find(selector);
				target.classList.add("hit");
				pointer.classList.add("tap");
				await wait(260);
				target.classList.remove("hit");
				pointer.classList.remove("tap");
			},
			type: async (selector, text) => {
				const target = find(selector);
				target.classList.add("typing");
				for (let end = isFast() ? text.length : 1; end <= text.length; end++) {
					target.textContent = text.slice(0, end);
					await wait(38);
				}
				target.classList.remove("typing");
			},
			pane: (html) => {
				find(".pane").classList.toggle("open", html !== undefined);
				if (html !== undefined) {
					stage.fill(".pane", `<div class="in">${html}</div>`);
				}
			},
		};

		return stage;
	};

	const showUntil = async (id: number, first: number): Promise<void> => {
		let isFast = true;
		const stage = stageOf(id, () => isFast);
		pointer.style.opacity = "0";
		win.innerHTML = scene.start;
		win.classList.add("fast");
		for (const [index, beat] of scene.beats.entries()) {
			if (index === first && !isStill) {
				isFast = false;
				win.classList.remove("fast");
			}
			if (index >= first) {
				onBeat(index);
			}
			await beat.play(stage);
			if (isStill && index === first) {
				return;
			}
			await stage.wait(beat.hold ?? 900);
		}
		await stage.wait(2600);
	};

	const start = async (first: number): Promise<void> => {
		const id = ++run;
		try {
			await showUntil(id, first);
			while (!isStill) {
				await showUntil(id, 0);
			}
		} catch (error) {
			if (error !== STOPPED) {
				throw error;
			}
		}
	};

	void start(isStill ? scene.still : 0);

	return {
		toggle: () => {
			pause(!isPaused);
		},
		goTo: (beat) => {
			pause(false);
			void start(beat);
		},
		stop: () => {
			run++;
			sizes.disconnect();
		},
	};
}
