import type { GrammarReviewCard } from "../grammar/entities/GrammarReviewCard";
import type { GrammarEntry } from "../grammar/types";
import type { ScriptPropertyCard } from "../script/entities/ScriptPropertyCard";
import type { ReviewableCard } from "../srs/entities/ReviewableCard";
import type { VocabEntry } from "../vocabulary/types";

/**
 * Where a card sits in its pool's course: lesson for script, frequency rank
 * for words, lesson number for grammar. Sentences have no declared order and
 * fall back to their ids.
 */
export function courseOrderFor(
	vocabulary: readonly VocabEntry[],
	grammar: readonly GrammarEntry[],
): (card: ReviewableCard) => number {
	const ranks = new Map(vocabulary.map((entry) => [entry.thai, entry.rank]));
	const grammarLessons = new Map(
		grammar.map((entry) => [entry.id, entry.lessonNumber]),
	);
	const unranked = Number.MAX_SAFE_INTEGER;

	return (card) => {
		switch (card.pool) {
			case "script":
				return (card as ScriptPropertyCard).lessonNumber;
			case "vocab":
				return ranks.get(card.id.split(":")[1] ?? "") ?? unranked;
			case "grammar":
				return (
					grammarLessons.get((card as GrammarReviewCard).grammarId) ?? unranked
				);
			case "sentence":
				return 0;
		}
	};
}
