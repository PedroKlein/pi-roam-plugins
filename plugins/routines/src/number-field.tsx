import type { ReactNode } from "react";
import { TypedField } from "./typed-field.tsx";

/** A number that counts once it is between `min` and `max`, and goes back to what counts when left. */
export function NumberField({
	label,
	value,
	min,
	max,
	whole = true,
	onChange,
}: {
	readonly label: string;
	readonly value: number;
	readonly min: number;
	readonly max: number;
	readonly whole?: boolean;
	readonly onChange: (value: number) => void;
}): ReactNode {
	const test = (text: string): boolean => {
		const number = Number(text);

		return text.trim() !== "" && number >= min && number <= max && (!whole || Number.isInteger(number));
	};

	return (
		<TypedField
			inputMode={whole ? "numeric" : "decimal"}
			label={label}
			onChange={(text) => {
				onChange(Number(text));
			}}
			pattern={{ test }}
			value={String(value)}
		/>
	);
}
