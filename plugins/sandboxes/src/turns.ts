export interface Turns {
	readonly isBusy: (session: string) => boolean;
	/** Runs `step` once every earlier one for `session` settled. */
	readonly take: <T>(session: string, step: () => Promise<T>) => Promise<T>;
}

export function turnsOfSessions(): Turns {
	const turns = new Map<string, Promise<unknown>>();

	return {
		isBusy: (session: string): boolean => turns.has(session),
		take: async <T>(session: string, step: () => Promise<T>): Promise<T> => {
			const before = turns.get(session) ?? Promise.resolve();
			const turn = before.catch(() => undefined).then(step);
			turns.set(session, turn);

			try {
				return await turn;
			} finally {
				if (turns.get(session) === turn) {
					turns.delete(session);
				}
			}
		},
	};
}
