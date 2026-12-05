import { type KeyboardEvent, useContext, useState } from "react";
import { Button } from "@/presentation/components/ui/button";
import { itemKeyOfCardId } from "../../../domain/study/itemKey";
import { AppContext } from "../../context/AppContext";
import { MnemonicBlock } from "../molecules/MnemonicBlock";

const LABEL = "My mnemonic";

function Editor({
	initial,
	onSave,
	onCancel,
}: {
	initial: string;
	onSave: (text: string) => void;
	onCancel: () => void;
}) {
	const [draft, setDraft] = useState(initial);
	return (
		<div className="space-y-2">
			<textarea
				// biome-ignore lint/a11y/noAutofocus: opened by an explicit tap on "edit"
				autoFocus
				aria-label={LABEL}
				value={draft}
				onChange={(e) => setDraft(e.target.value)}
				// Quizzes and pagers listen for digits, space and arrows on the
				// window; typing must not answer the card.
				onKeyDown={(e: KeyboardEvent) => e.stopPropagation()}
				rows={4}
				className="w-full rounded-xl p-3 text-sm outline-none"
				style={{
					background: "var(--color-surface-2)",
					color: "var(--color-text)",
					border: "1px solid var(--color-border)",
				}}
			/>
			<div className="flex gap-2">
				<Button type="button" className="flex-1" onClick={() => onSave(draft)}>
					Save
				</Button>
				<Button type="button" variant="outline" onClick={onCancel}>
					Cancel
				</Button>
			</div>
		</div>
	);
}

function Controls({ itemKey }: { itemKey: string }) {
	const app = useContext(AppContext);
	const [editing, setEditing] = useState(false);
	// The services are read directly, so a change here re-renders even where
	// the app-wide refresh has nothing new to hand down.
	const [, setVersion] = useState(0);
	if (!app) return null;

	const { mnemonics, drill, refresh } = app;
	const text = mnemonics.get(itemKey);
	const drilled = drill.isDrilled(itemKey);
	const changed = () => {
		setVersion((v) => v + 1);
		refresh();
	};

	return (
		<div className="space-y-2 text-left">
			{editing ? (
				<Editor
					initial={text}
					onCancel={() => setEditing(false)}
					onSave={(draft) => {
						mnemonics.set(itemKey, draft);
						setEditing(false);
						changed();
					}}
				/>
			) : (
				text && (
					<div className="whitespace-pre-wrap">
						<MnemonicBlock label={LABEL} text={text} />
					</div>
				)
			)}
			<div className="flex flex-wrap gap-2 justify-center">
				{!editing && (
					<Button
						type="button"
						variant="outline"
						onClick={() => setEditing(true)}
					>
						{text ? "Edit my mnemonic" : "Add my mnemonic"}
					</Button>
				)}
				{(drilled || drill.canDrill(itemKey)) && (
					<Button
						type="button"
						variant={drilled ? "secondary" : "outline"}
						onClick={() => {
							if (drilled) drill.unflag(itemKey);
							else drill.flag(itemKey);
							changed();
						}}
					>
						{drilled ? "Stop drilling" : "Drill this item"}
					</Button>
				)}
			</div>
		</div>
	);
}

/** The learner's own mnemonic for an item, and its drill flag. */
export function ItemTools({ itemKey }: { itemKey: string }) {
	// Keyed so a half-written draft never carries over to the next item.
	return <Controls key={itemKey} itemKey={itemKey} />;
}

/**
 * The learner's mnemonic, read-only, for quizzes that move on by themselves.
 * Renders nothing outside the app, where quiz components are also used.
 */
export function MyMnemonicNote({ cardId }: { cardId: string }) {
	const app = useContext(AppContext);
	const text = app?.mnemonics.get(itemKeyOfCardId(cardId));
	if (!text) return null;
	return (
		<div className="whitespace-pre-wrap">
			<MnemonicBlock label={LABEL} text={text} />
		</div>
	);
}
