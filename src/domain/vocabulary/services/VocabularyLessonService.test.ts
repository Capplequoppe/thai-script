import { beforeEach, describe, expect, it } from "vitest";
import {
	InMemoryStorage,
	migrateState,
} from "../../../infrastructure/persistence/Storage";
import { StorageCardRepository } from "../../../infrastructure/persistence/StorageCardRepository";
import { StorageLearnerStateRepository } from "../../../infrastructure/persistence/StorageLearnerStateRepository";
import { lessonEntryByNumber } from "../../script/data/lessonSequence";
import { ApprenticeService } from "../../shared/services/ApprenticeService";
import type { SrsData } from "../../shared/types";
import { DEFAULT_SRS_DATA } from "../../shared/types";
import { RecallRating } from "../../srs/value-objects/RecallRating";
import { VocabCard } from "../entities/VocabCard";
import type { VocabEntry } from "../types";
import { VocabularyService } from "./VocabularyLessonService";

/**
 * Positions of the lessons `symbols.ts` files under these numbers.
 *
 * These fixtures mean "the learner has finished the lesson that teaches ม and
 * the one that teaches the low-class rule" — not "positions 1 and 2". Resolved
 * through the sequence so that inserting a lesson ahead of them moves the
 * fixtures with them rather than leaving them pointing somewhere else.
 */
const taught = (...legacyNumbers: number[]): number[] =>
	legacyNumbers.map((n) => lessonEntryByNumber(n)?.position ?? n);

function makeEntry(overrides: Partial<VocabEntry> = {}): VocabEntry {
	return {
		thai: "มา",
		romanization: "maa",
		word_class: "verb",
		english: "to come",
		rank: 1,
		frequency: 100000,
		mnemonic: null,
		characters: ["ม", "า"],
		syllables: [],
		toneRules: ["low-live"],
		toneStatus: "verified",
		specialRules: [],
		thai_audio_file: null,
		english_audio_file: null,
		image_file: null,
		samples: [],
		source: "test",
		...overrides,
	};
}

// Lesson 1 provides consonants ม, น and vowel า.
// Lesson 2 provides consonants ง, ย, ว and tone rule "low-live".
// A word using ม + า with tone rule "low-live" requires lessons 1 and 2.

describe("VocabularyService", () => {
	let storage: InMemoryStorage;
	let cardRepo: StorageCardRepository;
	let stateRepo: StorageLearnerStateRepository;

	beforeEach(() => {
		storage = new InMemoryStorage();
		cardRepo = new StorageCardRepository(storage);
		stateRepo = new StorageLearnerStateRepository(storage);
	});

	it("returns no unlocked words when no lessons are completed", () => {
		const vocabulary = [makeEntry()];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		expect(service.getUnlockedWords()).toHaveLength(0);
	});

	it("unlocks words when all characters and tone rules are mastered", () => {
		const vocabulary = [makeEntry()];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		const unlocked = service.getUnlockedWords();
		expect(unlocked).toHaveLength(1);
		expect(unlocked[0]?.thai).toBe("มา");
	});

	// The join-key proof for the lesson-identity migration. The mastered
	// characters and tone rules gate `getUnlockedWords()` through the private
	// helpers, so the words a converted state unlocks cover both joins. A
	// part-way learner is the interesting case — an empty or complete one
	// would pass under many wrong mappings.
	//
	// This used to assert identical output either side of `migrateState`,
	// which held only while legacy number and position were the same integer.
	// `lesson-loops` ended that, so the assertion is now the one that was
	// always the point: a state written in legacy space unlocks the right
	// words once converted, and converting it again does not move it.
	it("unlocks the right words once a legacy state is converted, and stays put", () => {
		const vocabulary = [
			makeEntry(),
			makeEntry({
				thai: "กา",
				characters: ["ก", "า"],
				toneRules: ["mid-live"],
				rank: 2,
				english: "crow",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		// Legacy space: the numbers `symbols.ts` files lessons under, and no
		// epoch stamp — exactly what a state written before the resequence
		// holds on disk.
		const state = storage.load();
		state.completedLessons = [1, 2];
		state.currentLesson = 3;
		state.lessonEpoch = undefined;
		storage.save(state);

		storage.save(migrateState(storage.load()));

		// Non-vacuous: one word is unlocked and one still locked.
		expect(service.getUnlockedWords().map((w) => w.thai)).toEqual(["มา"]);
		// The learner landed on the lessons that teach ม, า and "low-live",
		// wherever the sequence currently puts them.
		expect(storage.load().completedLessons).toEqual(
			expect.arrayContaining(taught(1, 2)),
		);

		// Converting an already-converted state must be a no-op. Without the
		// epoch guard each load would read the positions as legacy numbers and
		// walk the learner one lesson further along every time.
		const once = storage.load().completedLessons;
		storage.save(migrateState(storage.load()));
		expect(storage.load().completedLessons).toEqual(once);
	});

	it("does not unlock words when only characters are mastered but tone rules are missing", () => {
		const vocabulary = [makeEntry()];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1); // Has ม, า but not tone rule "low-live" (lesson 2)
		storage.save(state);

		expect(service.getUnlockedWords()).toHaveLength(0);
	});

	it("returns unlearned words sorted by rank", () => {
		const vocabulary = [
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 50,
				english: "rice field",
			}),
			makeEntry({
				thai: "มา",
				characters: ["ม", "า"],
				rank: 10,
				english: "to come",
			}),
			makeEntry({
				thai: "นาน",
				characters: ["น", "า"],
				rank: 30,
				english: "long time",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		const unlearned = service.getUnlearnedWords();
		expect(unlearned.map((w) => w.rank)).toEqual([10, 30, 50]);
	});

	it("getNextLesson returns a batch of up to 5 words", () => {
		const vocabulary = Array.from({ length: 8 }, (_, i) =>
			makeEntry({
				thai: `มา${i}`,
				english: `word-${i}`,
				rank: i + 1,
			}),
		);
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		const lesson = service.getNextLesson();
		expect(lesson).not.toBeNull();
		expect(lesson?.words).toHaveLength(5);
	});

	it("getNextLesson excludes already-learned words", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 2,
				english: "rice field",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		state.vocabCards["vocab:มา:thaiToEnglish"] = {
			id: "vocab:มา:thaiToEnglish",
			promptWord: "มา",
			property: "thaiToEnglish",
			question: "What does this word mean?",
			correctAnswer: "to come",
			choices: ["to come"],
			srs: {
				easeFactor: 2.0,
				interval: 10,
				repetitions: 0,
				learningStep: 1,
				nextReviewDate: new Date().toISOString(),
				lastReviewDate: null,
			},
		};
		storage.save(state);

		const lesson = service.getNextLesson();
		expect(lesson).not.toBeNull();
		expect(lesson?.words).toHaveLength(1);
		expect(lesson?.words[0]?.thai).toBe("นา");
	});

	it("getNextLesson returns null when no unlearned words are available", () => {
		const vocabulary = [makeEntry()];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		state.vocabCards["vocab:มา:thaiToEnglish"] = {
			id: "vocab:มา:thaiToEnglish",
			promptWord: "มา",
			property: "thaiToEnglish",
			question: "What does this word mean?",
			correctAnswer: "to come",
			choices: ["to come"],
			srs: {
				easeFactor: 2.0,
				interval: 10,
				repetitions: 0,
				learningStep: 1,
				nextReviewDate: new Date().toISOString(),
				lastReviewDate: null,
			},
		};
		storage.save(state);

		expect(service.getNextLesson()).toBeNull();
	});

	it("generateLessonCards returns cards without saving; commitLessonCards persists them", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 2,
				english: "rice field",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		const cards = service.generateLessonCards();

		// Each word without audio produces 3 cards (thaiToEnglish + englishToThai + spelling)
		expect(cards).toHaveLength(6);

		// Cards are NOT yet saved
		const midState = storage.load();
		expect(Object.keys(midState.vocabCards)).toHaveLength(0);

		// Commit saves them
		if (!cards) throw new Error("Expected cards");
		service.commitLessonCards(cards);

		const savedState = storage.load();
		expect(Object.keys(savedState.vocabCards)).toHaveLength(6);
		expect(savedState.vocabCards["vocab:มา:thaiToEnglish"]).toBeDefined();
		expect(savedState.vocabCards["vocab:นา:englishToThai"]).toBeDefined();
	});

	it("generateLessonCards throws when no vocabulary words are available", () => {
		const service = new VocabularyService(cardRepo, stateRepo, []);

		expect(() => service.generateLessonCards()).toThrow(
			"No vocabulary words available to learn",
		);
	});

	it("getUnlockedCount returns count of all unlocked words", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 2,
				english: "rice field",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		expect(service.getUnlockedCount()).toBe(2);
	});

	it("excludes words outside the rank window even when character mastery qualifies them", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 30,
				english: "rice field",
			}),
			makeEntry({
				thai: "นาน",
				characters: ["น", "า"],
				rank: 60,
				english: "long time",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		// All 3 words pass mastery filter. First unlearned rank is 1, window is 1–50.
		// Rank 60 is outside the window.
		const unlocked = service.getUnlockedWords();
		expect(unlocked.map((w) => w.thai).sort()).toEqual(["นา", "มา"]);
	});

	it("slides the rank window forward as lower-rank words are learned", () => {
		const vocabulary = Array.from({ length: 6 }, (_, i) =>
			makeEntry({
				thai: `มา${i}`,
				english: `word-${i}`,
				rank: (i + 1) * 10, // ranks 10, 20, 30, 40, 50, 60
			}),
		);
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		// Learn the first word (rank 10) so the window starts at rank 20 → 20–69
		state.vocabCards["vocab:มา0:thaiToEnglish"] = {
			id: "vocab:มา0:thaiToEnglish",
			promptWord: "มา0",
			property: "thaiToEnglish",
			question: "What does this word mean?",
			correctAnswer: "word-0",
			choices: ["word-0"],
			srs: {
				easeFactor: 2.0,
				interval: 10,
				repetitions: 0,
				learningStep: 1,
				nextReviewDate: new Date().toISOString(),
				lastReviewDate: null,
			},
		};
		storage.save(state);

		const unlocked = service.getUnlockedWords();
		// Learned word (rank 10) always included; window 20–69 includes ranks 20,30,40,50,60
		expect(unlocked).toHaveLength(6);
	});

	it("excludes null-rank words from the rank window", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: null,
				english: "rice field",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		const unlocked = service.getUnlockedWords();
		expect(unlocked).toHaveLength(1);
		expect(unlocked[0]?.thai).toBe("มา");
	});

	it("includes learned words with null rank in unlocked set", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: null, english: "to come" }),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		state.vocabCards["vocab:มา:thaiToEnglish"] = {
			id: "vocab:มา:thaiToEnglish",
			promptWord: "มา",
			property: "thaiToEnglish",
			question: "What does this word mean?",
			correctAnswer: "to come",
			choices: ["to come"],
			srs: {
				easeFactor: 2.0,
				interval: 10,
				repetitions: 0,
				learningStep: 1,
				nextReviewDate: new Date().toISOString(),
				lastReviewDate: null,
			},
		};
		storage.save(state);

		const unlocked = service.getUnlockedWords();
		expect(unlocked).toHaveLength(1);
		expect(unlocked[0]?.thai).toBe("มา");
	});

	it("getLearnedCount returns count of words with generated cards", () => {
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 2,
				english: "rice field",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		expect(service.getLearnedCount()).toBe(0);

		const cards = service.generateLessonCards();
		if (!cards) throw new Error("Expected cards");
		service.commitLessonCards(cards);

		expect(service.getLearnedCount()).toBe(2); // 2 distinct words
	});

	it("getLearnedEntries returns full VocabEntry for learned words sorted by rank", () => {
		// Vocabulary declared in reverse rank order so the .sort() is actually exercised.
		const vocabulary = [
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 2,
				english: "rice field",
			}),
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		storage.save(state);

		expect(service.getLearnedEntries()).toHaveLength(0); // none learned yet

		const cards = service.generateLessonCards();
		if (!cards) throw new Error("Expected cards");
		service.commitLessonCards(cards);

		const entries = service.getLearnedEntries();
		expect(entries).toHaveLength(2);
		// rank 1 must come first regardless of declaration order
		expect(entries[0]?.thai).toBe("มา");
		expect(entries[1]?.thai).toBe("นา");
	});

	it("getLearnedEntries sorts null-rank entries after ranked entries", () => {
		// Seed cards for both words directly so we can test sort behaviour for a
		// null-rank entry without going through the unlock/lesson pipeline (which
		// excludes null-rank words from the rank window by design).
		const vocabulary = [
			makeEntry({ thai: "มา", rank: 1, english: "to come" }),
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				english: "rice field",
				rank: undefined,
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2);
		const baseSrs = {
			easeFactor: 2.0,
			interval: 10,
			repetitions: 0,
			learningStep: 1,
			nextReviewDate: new Date().toISOString(),
			lastReviewDate: null,
		};
		state.vocabCards["vocab:มา:thaiToEnglish"] = {
			id: "vocab:มา:thaiToEnglish",
			promptWord: "มา",
			property: "thaiToEnglish",
			question: "What does this word mean?",
			correctAnswer: "to come",
			choices: ["to come"],
			srs: baseSrs,
		};
		state.vocabCards["vocab:นา:thaiToEnglish"] = {
			id: "vocab:นา:thaiToEnglish",
			promptWord: "นา",
			property: "thaiToEnglish",
			question: "What does this word mean?",
			correctAnswer: "rice field",
			choices: ["rice field"],
			srs: baseSrs,
		};
		storage.save(state);

		const entries = service.getLearnedEntries();
		expect(entries).toHaveLength(2);
		// ranked entry (rank 1) must sort before the null-rank entry
		expect(entries[0]?.thai).toBe("มา");
		expect(entries[1]?.thai).toBe("นา");
	});

	it("getLearnedEntries returns empty array when no cards exist", () => {
		const vocabulary = [makeEntry()];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
		expect(service.getLearnedEntries()).toHaveLength(0);
	});

	describe("isPullable / getPullableWords / getMissingPrerequisites", () => {
		it("isPullable is true for a mastered, uncarded word", () => {
			const vocabulary = [makeEntry()];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);

			expect(service.isPullable(vocabulary[0]!)).toBe(true);
		});

		it("isPullable is false once the word already has cards", () => {
			const vocabulary = [makeEntry()];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);
			cardRepo.saveAll([
				VocabCard.fromDTO({
					id: "vocab:มา:thaiToEnglish",
					promptWord: "มา",
					property: "thaiToEnglish",
					question: "q",
					correctAnswer: "a",
					choices: ["a"],
					srs: DEFAULT_SRS_DATA,
				}),
			]);

			expect(service.isPullable(vocabulary[0]!)).toBe(false);
		});

		it("isPullable is false when script isn't mastered, regardless of rank", () => {
			const vocabulary = [makeEntry({ rank: null })];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

			expect(service.isPullable(vocabulary[0]!)).toBe(false);
		});

		it("getPullableWords includes a mastered word with rank: null", () => {
			const vocabulary = [makeEntry({ rank: null })];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);

			const pullable = service.getPullableWords();
			expect(pullable.map((e) => e.thai)).toEqual(["มา"]);
		});

		it("getMissingPrerequisites lists the still-missing tone rule when only characters are mastered", () => {
			const vocabulary = [makeEntry()];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
			const state = storage.load();
			state.completedLessons = taught(1); // characters mastered, tone rule "low-live" (lesson 2) is not
			storage.save(state);

			expect(service.getMissingPrerequisites(vocabulary[0]!)).toEqual({
				characters: [],
				toneRules: ["low-live"],
			});
		});

		it("getMissingPrerequisites returns empty arrays for a fully mastered word", () => {
			const vocabulary = [makeEntry()];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);

			expect(service.getMissingPrerequisites(vocabulary[0]!)).toEqual({
				characters: [],
				toneRules: [],
			});
		});

		it("getAllWords returns every entry regardless of mastery, rank, or learned state", () => {
			const vocabulary = [
				makeEntry({ thai: "มา", rank: 1 }),
				makeEntry({ thai: "นา", characters: ["น", "า"], rank: null }),
			];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

			expect(service.getAllWords().map((e) => e.thai)).toEqual(["มา", "นา"]);
		});
	});

	describe("addWord", () => {
		const properties = () =>
			cardRepo.findAll("vocab").map((c) => (c as VocabCard).property);

		it("gives every card for a word whose script is taught", () => {
			const service = new VocabularyService(cardRepo, stateRepo, [makeEntry()]);
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);

			expect(service.addWord("มา")).toBe(true);
			expect(properties()).toContain("spelling");
			expect(service.getMyWords().map((w) => w.thai)).toEqual(["มา"]);
		});

		it("gives only meaning cards until the script is taught, then the rest", () => {
			const service = new VocabularyService(cardRepo, stateRepo, [makeEntry()]);

			expect(service.addWord("มา")).toBe(true);
			expect(properties().sort()).toEqual(["englishToThai", "thaiToEnglish"]);
			expect(service.getUnlockedWords().map((w) => w.thai)).toEqual(["มา"]);

			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);
			service.reconcileCards();

			expect(properties()).toContain("spelling");
		});

		it("removes an added word, and only an added one", () => {
			const service = new VocabularyService(cardRepo, stateRepo, [makeEntry()]);
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			storage.save(state);
			service.commitLessonCards(service.generateLessonCards() ?? []);

			expect(service.removeWord("มา")).toBe(false);
			expect(properties().length).toBeGreaterThan(0);

			for (const card of cardRepo.findAll("vocab")) {
				cardRepo.remove(card.id, "vocab");
			}
			service.addWord("มา");
			expect(service.removeWord("มา")).toBe(true);
			expect(properties()).toEqual([]);
			expect(service.getMyWords()).toEqual([]);
		});

		it("ignores the apprentice cap", () => {
			const service = new VocabularyService(
				cardRepo,
				stateRepo,
				[makeEntry()],
				new ApprenticeService(cardRepo, 0, stateRepo),
			);

			expect(service.addWord("มา")).toBe(true);
		});

		it("refuses an unknown word, and a word already learned", () => {
			const service = new VocabularyService(cardRepo, stateRepo, [makeEntry()]);

			expect(service.addWord("ไม่มี")).toBe(false);
			expect(service.addWord("มา")).toBe(true);
			expect(service.addWord("มา")).toBe(false);
		});
	});

	it("anchors rank window to the first unlearned word regardless of mastery", () => {
		const vocabulary = [
			// Rank 1: NOT mastered (requires unknown character ก)
			makeEntry({
				thai: "กา",
				characters: ["ก", "า"],
				rank: 1,
				english: "crow",
				toneRules: ["mid-live"],
				toneStatus: "verified",
				specialRules: [],
			}),
			// Rank 10: mastered
			makeEntry({
				thai: "มา",
				characters: ["ม", "า"],
				rank: 10,
				english: "to come",
			}),
			// Rank 60: mastered but should be outside window (1 + 50 - 1 = 50)
			makeEntry({
				thai: "นา",
				characters: ["น", "า"],
				rank: 60,
				english: "rice field",
			}),
		];
		const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

		const state = storage.load();
		state.completedLessons = taught(1, 2); // masters ม, น, า and "low-live" but NOT ก or "mid-live"
		storage.save(state);

		const unlocked = service.getUnlockedWords();
		// กา is locked (not mastered), but it anchors the window at rank 1 → max rank 50.
		// มา (rank 10) is mastered and within window → included.
		// นา (rank 60) is mastered but outside window → excluded.
		expect(unlocked.map((w) => w.thai)).toEqual(["มา"]);
	});

	describe("apprentice word gating", () => {
		function makeLearningVocabCard(
			promptWord: string,
			cardSuffix: string,
		): object {
			return {
				id: `vocab:${promptWord}:${cardSuffix}`,
				promptWord,
				property: cardSuffix,
				question: "test",
				correctAnswer: "test",
				choices: ["test"],
				srs: {
					easeFactor: 2.0,
					interval: 10,
					repetitions: 0,
					learningStep: 1,
					nextReviewDate: new Date().toISOString(),
					lastReviewDate: null,
					lapseCount: 0,
				},
			};
		}

		function seedApprenticeWords(count: number): void {
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			for (let i = 0; i < count; i++) {
				const word = `word${i}`;
				state.vocabCards[`vocab:${word}:thaiToEnglish`] = makeLearningVocabCard(
					word,
					"thaiToEnglish",
				) as SrsData;
			}
			storage.save(state);
		}

		it("without an ApprenticeService, gating is a no-op regardless of apprentice word count", () => {
			seedApprenticeWords(20);
			const vocabulary = [makeEntry()];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);
			expect(service.getNextLesson()).not.toBeNull();
		});

		it("getNextLesson returns null once the ApprenticeService's general limit is reached", () => {
			seedApprenticeWords(20);
			const vocabulary = [makeEntry()];
			const apprenticeService = new ApprenticeService(cardRepo, 20);
			const service = new VocabularyService(
				cardRepo,
				stateRepo,
				vocabulary,
				apprenticeService,
			);
			expect(service.getNextLesson()).toBeNull();
		});

		it("generateLessonCards returns null once the ApprenticeService's general limit is reached", () => {
			seedApprenticeWords(20);
			const vocabulary = [makeEntry()];
			const apprenticeService = new ApprenticeService(cardRepo, 20);
			const service = new VocabularyService(
				cardRepo,
				stateRepo,
				vocabulary,
				apprenticeService,
			);
			expect(service.generateLessonCards()).toBeNull();
		});

		it("counts distinct words, not cards — multiple cards per word do not inflate the count", () => {
			const state = storage.load();
			state.completedLessons = taught(1, 2);
			// Add 19 words with 2 cards each = 38 cards but only 19 distinct words
			for (let i = 0; i < 19; i++) {
				const word = `word${i}`;
				state.vocabCards[`vocab:${word}:thaiToEnglish`] = makeLearningVocabCard(
					word,
					"thaiToEnglish",
				) as SrsData;
				state.vocabCards[`vocab:${word}:englishToThai`] = makeLearningVocabCard(
					word,
					"englishToThai",
				) as SrsData;
			}
			storage.save(state);

			const vocabulary = [makeEntry()];
			const apprenticeService = new ApprenticeService(cardRepo, 20);
			const service = new VocabularyService(
				cardRepo,
				stateRepo,
				vocabulary,
				apprenticeService,
			);
			// Only 19 distinct words — should still be allowed
			expect(service.getNextLesson()).not.toBeNull();
		});

		it("allows new lessons when fewer than the limit's words are at apprentice stage", () => {
			seedApprenticeWords(5);
			const vocabulary = [makeEntry()];
			const apprenticeService = new ApprenticeService(cardRepo, 20);
			const service = new VocabularyService(
				cardRepo,
				stateRepo,
				vocabulary,
				apprenticeService,
			);
			expect(service.getNextLesson()).not.toBeNull();
		});

		// This is the actual bug report: raising "Vocabulary & Grammar" in
		// Settings did nothing for vocab, because vocab never consulted
		// ApprenticeService/the stored limits at all — it had its own
		// permanently-hardcoded 20-word ceiling. Wiring it through
		// ApprenticeService.canStartLesson("vocab") is what makes the
		// settings-adjustable general limit actually take effect here.
		it("respects a raised general apprentice limit from settings", () => {
			seedApprenticeWords(25); // more than the old hardcoded 20
			stateRepo.setApprenticeLimits({ general: 150, script: 35, sentence: 60 });
			const vocabulary = [makeEntry()];
			const apprenticeService = new ApprenticeService(cardRepo, 100, stateRepo);
			const service = new VocabularyService(
				cardRepo,
				stateRepo,
				vocabulary,
				apprenticeService,
			);
			expect(service.getNextLesson()).not.toBeNull();
		});
	});

	describe("reconcileCards", () => {
		it("backfills an audio-gated card for an already-learned word once it gains audio, without touching its other cards' srs", () => {
			// Learn the word before it has audio: only the two always-generated
			// cards exist. Seeded directly (bypassing lesson unlock/generation)
			// since reconcileCards only cares that a card already exists.
			const thaiToEnglish = VocabCard.fromDTO({
				id: "vocab:มา:thaiToEnglish",
				question: "What does this word mean?",
				correctAnswer: "to come",
				choices: ["to come", "to go"],
				srs: DEFAULT_SRS_DATA,
				promptWord: "มา",
				property: "thaiToEnglish",
			});
			cardRepo.saveAll([thaiToEnglish]);

			// Rate it, giving it a review history distinct from a fresh card.
			thaiToEnglish.recordReview(RecallRating.GOOD, new Date().toISOString());
			cardRepo.save(thaiToEnglish);
			const ratedRepetitions = thaiToEnglish.schedule.repetitions;
			expect(ratedRepetitions).toBeGreaterThan(0);

			expect(
				cardRepo
					.findAll("vocab")
					.some((c) => c.id === "vocab:มา:audioRecognition"),
			).toBe(false);

			// Reboot with the content patch: the word now has audio.
			const withAudio = makeEntry({
				thai: "มา",
				thai_audio_file: "/thai-script/vocabulary/audio/maa_th.mp3",
			});
			const service = new VocabularyService(cardRepo, stateRepo, [withAudio]);
			service.reconcileCards();

			const persistedAfter = cardRepo.findAll("vocab");
			const audioRecognition = persistedAfter.find(
				(c) => c.id === "vocab:มา:audioRecognition",
			);
			expect(audioRecognition).toBeDefined();
			expect(audioRecognition?.audioUrl).toBe(
				"/thai-script/vocabulary/audio/maa_th.mp3",
			);
			// Newly-added card starts fresh, not graduated.
			expect(audioRecognition?.schedule.repetitions).toBe(0);

			// The sibling card's review history survives untouched.
			const thaiToEnglishAfter = persistedAfter.find(
				(c) => c.id === "vocab:มา:thaiToEnglish",
			);
			expect(thaiToEnglishAfter?.schedule.repetitions).toBe(ratedRepetitions);
		});

		// The end-to-end half of `reconcileCards`' `syllables` exception: a
		// learner who generated their tone card before `vocabulary.json`'s
		// tones were corrected has the old answer persisted, and `ToneQuiz`
		// grades against `correctAnswer` — so without this the right tone is
		// marked wrong forever.
		it("corrects a stale tone card's syllables and answer, keeping its schedule", () => {
			const word = makeEntry({
				thai: "รับ",
				// The tone as it now is, after the enrichment fix.
				syllables: [
					{
						text: "รับ",
						initialConsonant: "ร",
						vowel: "ั",
						finalConsonant: "บ",
						toneMark: null,
						consonantClass: "low",
						syllableType: "dead",
						tone: "high",
					},
				],
			});

			// Seed the card as the old generator would have written it.
			const stale = VocabCard.fromDTO({
				id: "vocab:รับ:toneIdentification",
				promptWord: "รับ",
				property: "toneIdentification",
				question: "What is the tone of each syllable?",
				correctAnswer: "falling",
				choices: [],
				syllables: [{ text: "รับ", tone: "falling" }],
				srs: { ...DEFAULT_SRS_DATA },
			});
			cardRepo.save(stale);
			stale.recordReview(RecallRating.GOOD, new Date().toISOString());
			cardRepo.save(stale);
			const ratedRepetitions = stale.schedule.repetitions;
			expect(ratedRepetitions).toBeGreaterThan(0);

			new VocabularyService(cardRepo, stateRepo, [word]).reconcileCards();

			const corrected = cardRepo
				.findAll("vocab")
				.find((c) => c.id === "vocab:รับ:toneIdentification") as VocabCard;
			expect(corrected.correctAnswer).toBe("high");
			expect(corrected.syllables).toEqual([{ text: "รับ", tone: "high" }]);
			// A content correction, not a reset.
			expect(corrected.schedule.repetitions).toBe(ratedRepetitions);
		});

		it("is a no-op for a word the learner hasn't started yet", () => {
			const vocabulary = [makeEntry({ thai_audio_file: "/audio/maa.mp3" })];
			const service = new VocabularyService(cardRepo, stateRepo, vocabulary);

			service.reconcileCards();

			expect(cardRepo.findAll("vocab")).toHaveLength(0);
		});
	});
});
