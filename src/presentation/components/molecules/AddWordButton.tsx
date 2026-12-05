import { Button } from "../ui/button";

interface Props {
	thai: string;
	/** Script the word needs that has not been taught yet. */
	missingPrerequisites: { characters: string[]; toneRules: string[] };
	onAdd: (thai: string) => void;
}

export function AddWordButton({ thai, missingPrerequisites, onAdd }: Props) {
	const missing = [
		...missingPrerequisites.characters.map((c) => `character ${c}`),
		...missingPrerequisites.toneRules.map((r) => `tone rule ${r}`),
	];
	return (
		<div className="space-y-1">
			<Button type="button" className="w-full" onClick={() => onAdd(thai)}>
				Add to my words
			</Button>
			{missing.length > 0 && (
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					Meaning and listening cards for now. Spelling and tone cards are added
					once you have learned: {missing.join(", ")}
				</p>
			)}
		</div>
	);
}
