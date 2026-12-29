// How a person wants their pets to behave: rows for the Pets page and for their own preferences.
import type { MessageData, Preference } from "@earendil-works/pi-roam/v1";
import { ErrorLine, SwitchRow, useAction } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	type PreferenceView,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import type { ReactElement } from "react";
import {
	Failed,
	Finished,
	Free,
	type FreeTime,
	type HowBig,
	Meets,
	Questions,
	Size,
	Thinks,
	type Way,
} from "../contract.ts";
import { messages } from "../messages.ts";
import { useWords, type Words } from "./words.ts";

type Name = Parameters<Words>[0];
export type Options<T extends string> = readonly { readonly value: T; readonly label: Name & `way${string}` }[];

export const WAYS: Options<Way> = [
	{ value: "over", label: "wayOver" },
	{ value: "home", label: "wayHome" },
	{ value: "off", label: "wayOff" },
];

export const FREE_TIMES: Options<FreeTime> = [
	{ value: "explore", label: "wayExplore" },
	{ value: "wander", label: "wayWander" },
	{ value: "still", label: "wayStill" },
	{ value: "hide", label: "wayHide" },
];

export const SIZES: Options<HowBig> = [
	{ value: "small", label: "waySmall" },
	{ value: "normal", label: "wayNormal" },
	{ value: "large", label: "wayLarge" },
];

/** The rows, in order. */
export const SETTINGS: readonly PreferenceView[] = [
	row(Questions, messages.message("questions"), messages.message("questionsHint"), choiceOf(Questions, WAYS)),
	row(Finished, messages.message("finished"), messages.message("finishedHint"), choiceOf(Finished, WAYS)),
	row(Failed, messages.message("failed"), messages.message("failedHint"), choiceOf(Failed, WAYS)),
	row(Free, messages.message("free"), messages.message("freeHint"), choiceOf(Free, FREE_TIMES)),
	row(Thinks, messages.message("thinks"), messages.message("thinksHint"), switchOf(Thinks)),
	row(Size, messages.message("size"), undefined, choiceOf(Size, SIZES)),
	row(Meets, messages.message("meets"), messages.message("meetsHint"), switchOf(Meets)),
];

function row(
	preference: Preference,
	title: MessageData,
	description: MessageData | undefined,
	component: PreferenceView["component"],
): PreferenceView {
	return {
		preference,
		title,
		...(description === undefined ? {} : { description }),
		group: messages.message("pets"),
		component,
	};
}

function choiceOf<T extends string>(preference: Preference<T>, options: Options<T>) {
	return function Choice(props: PreferenceControlProps): ReactElement {
		const t = useWords();
		const [value, set] = usePreference(preference);

		return (
			<PreferenceChoice
				{...props}
				onPick={set}
				options={options.map((option) => ({ value: option.value, label: t(option.label) }))}
				value={value}
			/>
		);
	};
}

function switchOf(preference: Preference<boolean>) {
	return function Switch({ label, description }: PreferenceControlProps): ReactElement {
		const [on, set] = usePreference(preference);
		const saving = useAction();

		return (
			<>
				<SwitchRow
					checked={on}
					description={description}
					label={label}
					onChange={(next) => {
						void saving.overlap(async (ctx) => set(next, ctx));
					}}
				/>
				{saving.error === undefined ? null : (
					<li>
						<ErrorLine text={saving.error} />
					</li>
				)}
			</>
		);
	};
}
