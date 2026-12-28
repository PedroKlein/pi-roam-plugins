// A small form over the page.
import { Button, Modal } from "@earendil-works/elanor-react";
import { ErrorLine } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import styles from "./tree.module.css";
import { useWords } from "./words.ts";

interface FormProps {
	readonly title: string;
	readonly submit: string;
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly disabled?: boolean;
	readonly onSubmit: () => void;
	readonly onClose: () => void;
	readonly children: ReactNode;
}

export function Form({ title, submit, pending, error, disabled, onSubmit, onClose, children }: FormProps): ReactNode {
	const t = useWords();

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport>
					<Modal.Popup className={styles["modal"]} data-tree-form="">
						<form
							className={styles["form"]}
							onSubmit={(event) => {
								event.preventDefault();
								onSubmit();
							}}
						>
							<Modal.Title>{title}</Modal.Title>
							{children}
							{error === undefined ? null : <ErrorLine text={error} />}
							<div className={styles["buttons"]}>
								<Button hierarchy="tertiary" onClick={onClose} type="button">
									{t("cancel")}
								</Button>
								<Button disabled={disabled === true} pending={pending} type="submit">
									{submit}
								</Button>
							</div>
						</form>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}
