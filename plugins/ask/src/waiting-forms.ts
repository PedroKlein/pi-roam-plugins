// The forms of this page that wait for an answer out of sight, for the button under the composer. A form counts once
// its conversation's transcript has drawn it.
import type { RequestId, SessionId } from "@earendil-works/pi-roam/v1";
import { type RefObject, useEffect, useRef, useSyncExternalStore } from "react";
import type { AskInput } from "../contract.ts";

interface Where {
	readonly session: SessionId | undefined;
	readonly conversation: AskInput["conversation"] | undefined;
}

interface WaitingForm extends Where {
	readonly questions: number;
	readonly element: Element;
}

let forms: ReadonlyMap<RequestId, WaitingForm> = new Map();
const listeners = new Set<() => void>();

/** The ref of the form of `request`, which counts while it `waits` and its element is out of sight. */
export function useWaitingForm(
	request: RequestId,
	{ waits, session, conversation, questions }: Where & { readonly waits: boolean; readonly questions: number },
): RefObject<HTMLDivElement | null> {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const element = ref.current;

		if (!waits || element === null) {
			return undefined;
		}

		const observer = new IntersectionObserver((entries) => {
			const hidden = entries.at(-1)?.isIntersecting === false;
			put(request, hidden ? { session, conversation, questions, element } : undefined);
		});

		observer.observe(element);

		return () => {
			observer.disconnect();
			put(request, undefined);
		};
	}, [request, waits, session, conversation, questions]);

	return ref;
}

export function useWaitingForms({ session, conversation }: Where): readonly WaitingForm[] {
	const all = useSyncExternalStore(subscribe, () => forms);

	return [...all.values()].filter((form) => form.session === session && form.conversation === conversation);
}

function put(request: RequestId, form: WaitingForm | undefined): void {
	const next = new Map(forms);

	if (form === undefined) {
		next.delete(request);
	} else {
		next.set(request, form);
	}

	forms = next;

	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
	};
}
