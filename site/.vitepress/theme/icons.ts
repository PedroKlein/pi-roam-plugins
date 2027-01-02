const PATHS = {
	plus: '<path d="M12 5v14M5 12h14"/>',
	search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
	folder: '<path d="M3 19V5h6l2 3h8v3M3 19l3-8h16l-3 8z"/>',
	archive: '<path d="M4 8h16v12H4zM3 4h18v4H3zM12 11v6m-3-3 3 3 3-3"/>',
	inbox: '<path d="M4 4h16v16H4zM4 14h5l1 2h4l1-2h5"/>',
	layers: '<path d="m12 3 9 6-9 6-9-6zM3 14l9 6 9-6"/>',
	gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.2 2.2m8.4 8.4 2.2 2.2m0-12.8-2.2 2.2m-8.4 8.4-2.2 2.2"/>',
	side: '<path d="M4 4h16v16H4zM10 4v16"/>',
	msg: '<path d="M4 4h16v13H8l-4 4z"/>',
	shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
	info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
	up: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
	check: '<path d="m5 13 4 4L19 7"/>',
	clock: '<path d="M4 5v5h5M4.5 10a8 8 0 1 1-.4 4M12 8v5l3 2"/>',
	box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
	cup: '<path d="M5 8h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 9h2a2 2 0 0 1 0 5h-2M8 2v3m4-3v3"/>',
	bell: '<path d="M6 17V10a6 6 0 0 1 12 0v7zM4 17h16M10 20h4"/>',
	mic: '<path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM6 11a6 6 0 0 0 12 0M12 17v4"/>',
	arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
	lock: '<path d="M6 11h12v9H6zM8 11V7a4 4 0 0 1 8 0v4"/>',
	close: '<path d="M6 6l12 12M18 6 6 18"/>',
	down: '<path d="m6 9 6 6 6-6"/>',
	right: '<path d="m9 6 6 6-6 6"/>',
	file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>',
	globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18"/>',
	pencil: '<path d="m4 20 1-5L16 4l4 4L9 19z"/>',
	branch:
		'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 5-12 3-12 7"/>',
	pull: '<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 8v8M18 16V9a3 3 0 0 0-3-3h-4m2.5-2.5L11 6l2.5 2.5"/>',
	list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>',
	terminal: '<path d="M3 5h18v14H3zM7 9l3 3-3 3M12 15h5"/>',
	play: '<path d="M7 4l12 8-12 8z"/>',
	book: '<path d="M4 5h6l2 2 2-2h6v14h-6l-2 1-2-1H4zM12 7v13"/>',
	user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-9 16-9 16 0"/>',
	eye: '<path d="M2 12c5-9 15-9 20 0-5 9-15 9-20 0z"/><circle cx="12" cy="12" r="3"/>',
	target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
} as const;

export type Icon = keyof typeof PATHS;

export const icon = (name: Icon): string =>
	`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
