import type { CardRepository } from "../../ports/CardRepository";
import type { LearnerStateRepository } from "../../ports/LearnerStateRepository";
import { lessonSequence } from "../../script/data/lessonSequence";
import {
	consonants,
	lessons,
	toneMarkRules,
	toneMarks,
	toneRules,
	vowels,
} from "../../script/data/symbols";
import type { ApprenticeService } from "../../shared/services/ApprenticeService";
import { reconcileGeneratedCards } from "../../shared/services/reconcileCards";
import { VocabCard } from "../entities/VocabCard";
import type { VocabEntry, VocabLessonSummary, VocabularyCard } from "../types";
import { CORPUS_MARK_ID } from "./toneExplanation";
import { generateVocabCards } from "./VocabCardGenerator";

const BATCH_SIZE = 5;
const RANK_WINDOW_SIZE = 50;
/** What a word can ask before its letters and tone rules have been taught. */
const MEANING_PROPERTIES: ReadonlySet<string> = new Set([
	"thaiToEnglish",
	"englishToThai",
	"audioRecognition",
]);

export class VocabularyService {
	constructor(
		private readonly cardRepo: CardRepository,
		private readonly stateRepo: LearnerStateRepository,
		private readonly vocabulary: VocabEntry[],
		private readonly apprenticeService?: ApprenticeService,
	) {}

	/** Extract the Thai word from a vocab card ID (format: vocab:{thai}:{property}). */
	private static thaiWordFromId(cardId: string): string {
		return cardId.split(":")[1] ?? "";
	}

	/** Get set of Thai words for which vocab cards have already been generated. */
	private getLearnedThaiWords(): Set<string> {
		const vocabCards = this.cardRepo.findAll("vocab");
		return new Set(
			vocabCards.map((c) => VocabularyService.thaiWordFromId(c.id)),
		);
	}

	/**
	 * The `symbols.ts` lesson keys for the learner's completed lessons.
	 * Completed lessons are positions in the declared sequence; `sym.lesson`
	 * and `rule.lesson` still carry the pre-migration integers, so the join
	 * routes through `lessonSequence` rather than comparing raw numbers.
	 */
	private getCompletedLegacyNumbers(): Set<number> {
		const completedLessons = this.stateRepo.getCompletedLessons();
		return new Set(
			completedLessons
				.map((position) => lessonSequence[position - 1]?.legacyNumber)
				.filter((legacy): legacy is number => legacy !== undefined),
		);
	}

	/** Get set of all Thai characters mastered from completed script lessons. */
	private getMasteredCharacters(): Set<string> {
		const completedLessons = this.getCompletedLegacyNumbers();
		const chars = new Set<string>();

		for (const sym of consonants) {
			if (sym.lesson != null && completedLessons.has(sym.lesson)) {
				chars.add(sym.character);
			}
		}
		for (const sym of vowels) {
			if (sym.lesson != null && completedLessons.has(sym.lesson)) {
				for (const ch of sym.character) {
					if ("\u0e00" <= ch && ch <= "\u0e7f") {
						chars.add(ch);
					}
				}
			}
		}
		for (const sym of toneMarks) {
			if (sym.lesson != null && completedLessons.has(sym.lesson)) {
				chars.add(sym.character);
			}
		}

		return chars;
	}

	/**
	 * Reading rules the learner has been taught, from the lessons they have
	 * completed. `lessons[].specialRulesIntroduced` has always declared
	 * these; until now nothing read it, so ห นำ and การันต์ were never
	 * taught and never required.
	 */
	private getMasteredSpecialRules(): Set<string> {
		const completed = this.stateRepo.getCompletedLessons();
		return new Set(
			lessons
				.filter((lesson) => completed.includes(lesson.number))
				.flatMap((lesson) => lesson.specialRulesIntroduced),
		);
	}

	/** Get set of all tone rule IDs mastered from completed script lessons. */
	private getMasteredToneRules(): Set<string> {
		const completedLessons = this.getCompletedLegacyNumbers();
		const rules = new Set<string>();

		for (const rule of toneRules) {
			if (completedLessons.has(rule.lesson)) {
				rules.add(rule.id);
			}
		}

		// `CORPUS_MARK_ID` rather than a copy of it kept here. The corpus and
		// the lessons spell these four marks differently — `mayjattawa` against
		// `mai chattawa` — and this map used to be retyped by hand, which made
		// a silent failure available: `isWordMastered` asks whether every id in
		// an entry's `toneRules` is in this set, so one spelling drifting apart
		// would mean the word is never unlocked, with no error anywhere.
		for (const rule of toneMarkRules) {
			if (completedLessons.has(rule.lesson)) {
				const markId = CORPUS_MARK_ID[rule.toneMarkName];
				if (markId) {
					rules.add(`${rule.consonantClass}-${markId}`);
				}
			}
		}

		return rules;
	}

	/** Check whether a word's characters and tone rules are fully mastered. */
	private isWordMastered(
		entry: VocabEntry,
		chars: Set<string>,
		rules: Set<string>,
	): boolean {
		return (
			entry.characters.every((ch) => chars.has(ch)) &&
			entry.toneRules.every((r) => rules.has(r))
		);
	}

	/** All words whose characters and tone rules are fully mastered, limited by rank window.
	 *
	 *  The rank window is computed against ALL vocabulary (not just mastered words):
	 *  1. Find the first unlearned word by rank (regardless of mastery).
	 *  2. Allow only words within RANK_WINDOW_SIZE of that rank.
	 *  3. Filter that slice to words whose characters and tone rules are mastered.
	 */
	getUnlockedWords(): VocabEntry[] {
		const learnedThaiWords = this.getLearnedThaiWords();

		// 1. Find the first unlearned word by rank across ALL vocabulary
		const sortedAll = [...this.vocabulary]
			// A word the learner wrote in is introduced by its rank like any
			// other, but must never hold the window in place while it waits.
			.filter((e) => e.rank != null && e.source !== "custom")
			.sort((a, b) => a.rank! - b.rank!);

		const firstUnlearned = sortedAll.find((e) => !learnedThaiWords.has(e.thai));
		const maxRank =
			firstUnlearned?.rank != null
				? firstUnlearned.rank + RANK_WINDOW_SIZE - 1
				: null;

		// 2. Apply rank window, then filter by mastery
		const chars = this.getMasteredCharacters();
		const rules = this.getMasteredToneRules();

		return this.vocabulary.filter((entry) => {
			if (learnedThaiWords.has(entry.thai)) return true;
			if (entry.rank == null) return false;
			if (maxRank == null) return false;
			return entry.rank <= maxRank && this.isWordMastered(entry, chars, rules);
		});
	}

	/** Unlocked words that don't yet have cards generated. Sorted by rank. */
	getUnlearnedWords(): VocabEntry[] {
		const learnedThaiWords = this.getLearnedThaiWords();

		return this.getUnlockedWords()
			.filter((e) => !learnedThaiWords.has(e.thai))
			.sort(
				(a, b) =>
					(a.rank ?? Number.POSITIVE_INFINITY) -
					(b.rank ?? Number.POSITIVE_INFINITY),
			);
	}

	/** Next batch of words to learn (up to BATCH_SIZE). */
	getNextLesson(): VocabLessonSummary | null {
		if (
			this.apprenticeService &&
			!this.apprenticeService.canStartLesson("vocab")
		) {
			return null;
		}

		const words = this.getUnlearnedWords();
		if (words.length === 0) return null;
		return { words: words.slice(0, BATCH_SIZE) };
	}

	/** Generate cards for the next lesson batch WITHOUT persisting them. */
	generateLessonCards(): VocabularyCard[] | null {
		if (
			this.apprenticeService &&
			!this.apprenticeService.canStartLesson("vocab")
		) {
			return null;
		}

		const lesson = this.getNextLesson();
		if (!lesson) throw new Error("No vocabulary words available to learn");

		const introducedChars = this.getMasteredCharacters();
		const masteredSpecialRules = this.getMasteredSpecialRules();
		return lesson.words.flatMap((entry) =>
			generateVocabCards(
				entry,
				this.vocabulary,
				introducedChars,
				masteredSpecialRules,
			),
		);
	}

	/** Persist previously generated lesson cards to the repository. */
	commitLessonCards(cards: VocabularyCard[]): void {
		const domainCards = cards.map((card) => VocabCard.fromDTO(card));
		this.cardRepo.saveAll(domainCards);
	}

	/** Count of unlocked (including learned) words. */
	getUnlockedCount(): number {
		return this.getUnlockedWords().length;
	}

	/** Count of words that are eligible but not yet learned. */
	getUnlearnedCount(): number {
		return this.getUnlearnedWords().length;
	}

	/** Count of words that have cards generated. */
	getLearnedCount(): number {
		return this.getLearnedThaiWords().size;
	}

	/** Full VocabEntry for every word the learner has cards for, sorted by rank. */
	getLearnedEntries(): VocabEntry[] {
		const learnedThaiWords = this.getLearnedThaiWords();
		return this.vocabulary
			.filter((entry) => learnedThaiWords.has(entry.thai))
			.sort(
				(a, b) =>
					(a.rank ?? Number.POSITIVE_INFINITY) -
					(b.rank ?? Number.POSITIVE_INFINITY),
			);
	}

	/**
	 * Script (characters + tone rules) is fully mastered and the word has no
	 * cards yet. Ignores rank/rank-window entirely — unlike getUnlockedWords,
	 * this is about script readiness only.
	 */
	isPullable(entry: VocabEntry): boolean {
		const learnedThaiWords = this.getLearnedThaiWords();
		if (learnedThaiWords.has(entry.thai)) return false;
		const chars = this.getMasteredCharacters();
		const rules = this.getMasteredToneRules();
		return this.isWordMastered(entry, chars, rules);
	}

	/** Every vocabulary entry that isPullable(), regardless of rank (including rank: null entries). */
	getPullableWords(): VocabEntry[] {
		const learnedThaiWords = this.getLearnedThaiWords();
		const chars = this.getMasteredCharacters();
		const rules = this.getMasteredToneRules();
		return this.vocabulary.filter(
			(entry) =>
				!learnedThaiWords.has(entry.thai) &&
				this.isWordMastered(entry, chars, rules),
		);
	}

	/** Which characters/tone rules are still missing for a word (for a "why is this locked" explanation). Empty arrays for a fully mastered word. */
	getMissingPrerequisites(entry: VocabEntry): {
		characters: string[];
		toneRules: string[];
	} {
		const chars = this.getMasteredCharacters();
		const rules = this.getMasteredToneRules();
		return {
			characters: entry.characters.filter((ch) => !chars.has(ch)),
			toneRules: entry.toneRules.filter((r) => !rules.has(r)),
		};
	}

	/**
	 * The cards a word can have today: all of them once its letters and tone
	 * rules are taught, and until then only the meaning and listening ones.
	 * `reconcileCards` adds the rest later. A card the learner already holds is
	 * always included, so that corrections still reach it.
	 */
	private cardsFor(
		entry: VocabEntry,
		held: ReadonlySet<string> = new Set(),
	): VocabularyCard[] {
		const chars = this.getMasteredCharacters();
		const cards = generateVocabCards(
			entry,
			this.vocabulary,
			chars,
			this.getMasteredSpecialRules(),
		);
		if (this.isWordMastered(entry, chars, this.getMasteredToneRules())) {
			return cards;
		}
		return cards.filter(
			(card) => MEANING_PROPERTIES.has(card.property) || held.has(card.id),
		);
	}

	/**
	 * Adds any word in the dictionary to review, whether or not its script has
	 * been taught. Ignores rank order and the apprentice cap: the learner chose
	 * this word. Returns false if it is unknown or already learned.
	 */
	addWord(thai: string, now: string = new Date().toISOString()): boolean {
		const entry = this.vocabulary.find((e) => e.thai === thai);
		if (!entry || this.getLearnedThaiWords().has(thai)) return false;
		this.commitLessonCards(this.cardsFor(entry));
		this.stateRepo.addMyWord(thai, now);
		return true;
	}

	/**
	 * Undoes `addWord`, review progress included. Only for words added that
	 * way: one learned through a lesson is not the learner's to take out here.
	 */
	removeWord(thai: string): boolean {
		if (!(thai in this.stateRepo.getMyWords())) return false;
		for (const card of this.cardRepo.findAll("vocab")) {
			if (VocabularyService.thaiWordFromId(card.id) === thai) {
				this.cardRepo.remove(card.id, "vocab");
			}
		}
		this.stateRepo.removeMyWord(thai);
		return true;
	}

	/** Words added from the dictionary, newest first. */
	getMyWords(): VocabEntry[] {
		const added = this.stateRepo.getMyWords();
		return this.getLearnedEntries()
			.filter((entry) => entry.thai in added)
			.sort((a, b) => added[b.thai]!.localeCompare(added[a.thai]!));
	}

	/** Every vocabulary entry, regardless of mastery, rank, or learned state. */
	getAllWords(): VocabEntry[] {
		return this.vocabulary;
	}

	/**
	 * Backfills already-learned words with any card the current generator
	 * would now produce for them that isn't persisted yet (e.g. audio landing
	 * for a word learned before it had any), or an `audioUrl` on a persisted
	 * card that previously had none. See `reconcileGeneratedCards` for the
	 * exact, deliberately narrow rules.
	 */
	reconcileCards(): void {
		const persisted = (this.cardRepo.findAll("vocab") as VocabCard[]).map(
			(card) => card.toDTO() as VocabularyCard,
		);
		const held = new Set(persisted.map((card) => card.id));
		const generated = this.getLearnedEntries().flatMap((entry) =>
			this.cardsFor(entry, held),
		);

		const toSave = reconcileGeneratedCards(persisted, generated);
		if (toSave.length === 0) return;

		this.cardRepo.saveAll(toSave.map((dto) => VocabCard.fromDTO(dto)));
	}
}
