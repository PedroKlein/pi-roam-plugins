import { Input } from "@earendil-works/elanor-react";
import { type ReactNode, useId, useState } from "react";
import styles from "./routines.module.css";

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
	const id = useId();
	const [typed, setTyped] = useState<string>();
	const shown = typed ?? String(value);

	const fits = (text: string): boolean => {
		const number = Number(text);

		return text.trim() !== "" && number >= min && number <= max && (!whole || Number.isInteger(number));
	};

	return (
		<div className={styles["short"]}>
			<label htmlFor={id}>{label}</label>
			<Input
				id={id}
				aria-invalid={!fits(shown)}
				inputMode={whole ? "numeric" : "decimal"}
				onBlur={() => {
					setTyped(undefined);
				}}
				onValueChange={(next) => {
					setTyped(next);

					if (fits(next)) {
						onChange(Number(next));
					}
				}}
				value={shown}
			/>
		</div>
	);
}
