import { Input } from "@earendil-works/elanor-react";
import { type ReactNode, useId, useState } from "react";
import styles from "./routines.module.css";

/** A short text that counts once it fits `pattern`, and goes back to what counts when left. */
export function TypedField({
	label,
	value,
	pattern,
	inputMode,
	onChange,
}: {
	readonly label: string;
	readonly value: string;
	readonly pattern: Pick<RegExp, "test">;
	readonly inputMode?: "decimal" | "numeric";
	readonly onChange: (value: string) => void;
}): ReactNode {
	const id = useId();
	const [typed, setTyped] = useState<string>();
	const shown = typed ?? value;

	return (
		<div className={styles["short"]}>
			<label htmlFor={id}>{label}</label>
			<Input
				id={id}
				aria-invalid={!pattern.test(shown)}
				{...(inputMode === undefined ? {} : { inputMode })}
				onBlur={() => {
					setTyped(undefined);
				}}
				onValueChange={(next) => {
					setTyped(next);

					if (pattern.test(next)) {
						onChange(next);
					}
				}}
				value={shown}
			/>
		</div>
	);
}
