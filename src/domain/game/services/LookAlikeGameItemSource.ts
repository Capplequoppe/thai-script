import type { CardRepository } from "../../ports/CardRepository";
import { VocabCard } from "../../vocabulary/entities/VocabCard";
import type { VocabEntry } from "../../vocabulary/types";
import { type LookAlikeWord, soundKey } from "./lookAlike";

/** `vocab:{thai}:{property}` → the Thai word, whatever the property. */
function thaiWordFromVocabCardId(id: string): string | null {
	const [prefix, thai] = id.split(":");
	if (prefix !== "vocab" || !thai) return null;
	return thai;
}

/**
 * The words the learner has met, ready to be compared for look-alikes.
 *
 * Not a `GameItemSource`, for the reason `MinimalPairGameItemSource` is not:
 * which words resemble each other is a question about the whole set of
 * learned words, not about one pool's cards. Cards decide which words have
 * been met; the `VocabEntry` supplies what to show, as everywhere else.
 * Read fresh per round — the learner's words grow between rounds, and the
 * word list itself can grow while the app is open (custom words).
 */
export class LookAlikeGameItemSource {
	constructor(
		private readonly cards: CardRepository,
		private readonly words: readonly VocabEntry[],
	) {}

	learnedWords(): LookAlikeWord[] {
		const byThai = new Map<string, VocabEntry>();
		for (const word of this.words) {
			// First entry wins, as in the other vocab-backed sources: the file
			// is rank-ordered and carries duplicate spellings.
			if (!byThai.has(word.thai)) byThai.set(word.thai, word);
		}

		const learned: LookAlikeWord[] = [];
		const seen = new Set<string>();
		for (const card of this.cards.findAll("vocab")) {
			if (!(card instanceof VocabCard)) continue;
			const thai = thaiWordFromVocabCardId(card.id);
			if (!thai || seen.has(thai)) continue;
			const entry = byThai.get(thai);
			if (!entry) continue;
			seen.add(thai);

			const key = soundKey(entry.romanization);
			if (key.length === 0) continue;
			learned.push({
				key,
				thaiWord: entry.thai,
				romanization: entry.romanization,
				englishMeaning: entry.english,
				audioUrl: entry.thai_audio_file ?? undefined,
			});
		}
		return learned;
	}
}
