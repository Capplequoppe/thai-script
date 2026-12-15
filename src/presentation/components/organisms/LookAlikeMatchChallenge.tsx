import { useCallback, useMemo, useState } from "react";
import type { LookAlikeGameItem } from "../../../domain/game/types";
import type { RecallRating } from "../../../domain/shared/types";
import { useResetOnCardChange } from "../../hooks/useResetOnCardChange";
import { CORRECT_RATING, INCORRECT_RATING } from "./MinimalPairChallenge";

interface Props {
	item: LookAlikeGameItem;
	onRate: (rating: RecallRating) => void;
}

function play(url: string): void {
	new Audio(url).play().catch(() => {});
}

/**
 * Pair every look-alike word with its meaning. When every option has a
 * recording the words on the left are clips only — match what you *hear* to
 * what it means — otherwise they are the Thai spellings. A pair that is
 * right locks and reveals the word; a wrong tap counts one mistake and the
 * learner tries again. A round with no mistakes is graded Good, anything
 * else 2, like every other auto-graded challenge here, and never touches
 * the SRS.
 */
export function LookAlikeMatchChallenge({ item, onRate }: Props) {
	const [matched, setMatched] = useState<ReadonlySet<string>>(new Set());
	const [selected, setSelected] = useState<string | null>(null);
	const [mistakes, setMistakes] = useState(0);
	const [wrong, setWrong] = useState<string | null>(null);
	const itemId = `${item.thaiWord}:${item.challengeDirection}`;

	useResetOnCardChange(itemId, () => {
		setMatched(new Set());
		setSelected(null);
		setMistakes(0);
		setWrong(null);
	});

	const bySound = item.options.every((option) => option.audioUrl);
	// Alphabetical, so the right-hand order is stable and unrelated to the
	// (shuffled) order of the words.
	const meanings = useMemo(
		() =>
			[...item.options].sort((a, b) =>
				a.englishMeaning.localeCompare(b.englishMeaning),
			),
		[item.options],
	);
	const done = matched.size === item.options.length;

	const pickMeaning = (thaiWord: string) => {
		if (selected === null) return;
		if (selected === thaiWord) {
			setMatched(new Set([...matched, thaiWord]));
			setSelected(null);
			setWrong(null);
		} else {
			setMistakes(mistakes + 1);
			setWrong(thaiWord);
		}
	};

	const handleContinue = useCallback(() => {
		onRate(mistakes === 0 ? CORRECT_RATING : INCORRECT_RATING);
	}, [onRate, mistakes]);

	return (
		<div className="space-y-6">
			<p
				className="text-center text-lg"
				style={{ color: "var(--color-text-muted)" }}
			>
				{bySound
					? "Match each sound to its meaning"
					: "Match each word to its meaning"}
			</p>

			<div className="grid grid-cols-2 gap-3">
				<div className="space-y-2">
					{item.options.map((option, index) => {
						const isMatched = matched.has(option.thaiWord);
						const isSelected = selected === option.thaiWord;
						return (
							<button
								key={option.thaiWord}
								type="button"
								disabled={isMatched}
								onClick={() => {
									setSelected(option.thaiWord);
									setWrong(null);
									if (bySound && option.audioUrl) play(option.audioUrl);
								}}
								className="w-full px-3 py-4 rounded-xl border min-h-[4rem] flex flex-col items-center justify-center"
								style={{
									background: isMatched
										? "var(--color-accent)"
										: "var(--color-surface)",
									borderColor: isSelected
										? "var(--color-primary)"
										: "var(--color-border)",
									borderWidth: isSelected ? 2 : 1,
									color: "var(--color-text)",
								}}
							>
								{bySound && !isMatched ? (
									<span>🔊 Clip {index + 1}</span>
								) : (
									<>
										<span className="thai text-3xl">{option.thaiWord}</span>
										{isMatched && (
											<span
												className="text-xs"
												style={{ color: "var(--color-text-muted)" }}
											>
												{option.romanization}
											</span>
										)}
									</>
								)}
							</button>
						);
					})}
				</div>

				<div className="space-y-2">
					{meanings.map((option) => {
						const isMatched = matched.has(option.thaiWord);
						return (
							<button
								key={option.thaiWord}
								type="button"
								disabled={isMatched}
								onClick={() => pickMeaning(option.thaiWord)}
								className="w-full px-3 py-4 rounded-xl border min-h-[4rem] text-sm"
								style={{
									background: isMatched
										? "var(--color-accent)"
										: wrong === option.thaiWord
											? "color-mix(in srgb, var(--color-danger) 12%, transparent)"
											: "var(--color-surface)",
									borderColor:
										wrong === option.thaiWord
											? "var(--color-danger)"
											: "var(--color-border)",
									color: "var(--color-text)",
								}}
							>
								{option.englishMeaning}
							</button>
						);
					})}
				</div>
			</div>

			{done && (
				<div
					style={{ animation: "slideUp 0.25s ease-out" }}
					className="space-y-4"
				>
					<p
						className="text-center text-lg font-semibold"
						style={{
							color:
								mistakes === 0 ? "var(--color-master)" : "var(--color-danger)",
						}}
					>
						{mistakes === 0
							? "All matched"
							: `Matched, with ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}`}
					</p>
					<button
						type="button"
						onClick={handleContinue}
						className="w-full py-4 rounded-xl text-lg font-semibold transition-colors"
						style={{ background: "var(--color-primary)", color: "white" }}
					>
						Continue
					</button>
				</div>
			)}
		</div>
	);
}
