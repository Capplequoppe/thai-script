import type { GrammarCard } from "../grammar/types";
import type { SentenceCard } from "../sentence/types";
import type { VocabularyCard } from "../vocabulary/types";
import type { CardPool } from "./CardPool";

// --- SRS Stages ---

export type SrsStage =
	| "Apprentice"
	| "Guru"
	| "Master"
	| "Enlightened"
	| "Burned";

export interface StageCounts {
	apprentice: number;
	guru: number;
	master: number;
	enlightened: number;
	burned: number;
}

// --- SRS Data ---

export interface SrsData {
	easeFactor: number;
	interval: number; // minutes
	repetitions: number;
	learningStep: number | null;
	nextReviewDate: string; // ISO string for serialization
	lastReviewDate: string | null;
	lapseCount?: number;
}

export const DEFAULT_SRS_DATA: SrsData = {
	easeFactor: 2.0,
	interval: 10,
	repetitions: 0,
	learningStep: 1,
	nextReviewDate: new Date().toISOString(),
	lastReviewDate: null,
	lapseCount: 0,
};

export type RecallRating = 1 | 2 | 3 | 4 | 5;

// --- Reviewable Properties ---

export type ConsonantProperty =
	| "recognition"
	| "class"
	| "initialSound"
	| "finalSound"
	| "deadLive"
	| "audioRecognition";
export type VowelProperty =
	| "recognition"
	| "length"
	| "position"
	| "audioRecognition";
export type ToneMarkProperty =
	| "recognition"
	| "effectPerClass"
	| "audioRecognition";
export type RareVowelProperty = "recognition" | "pronunciation" | "length";
export type NumeralProperty = "value" | "word" | "romanization";
export type PropertyType =
	| ConsonantProperty
	| VowelProperty
	| ToneMarkProperty
	| RareVowelProperty
	| NumeralProperty;

export interface SrsCard {
	id: string;
	question: string;
	correctAnswer: string;
	choices: string[];
	srs: SrsData;
	audioUrl?: string;
}

export interface PropertyCard extends SrsCard {
	symbolCharacter: string;
	property: PropertyType | "toneRule";
	/**
	 * The teaching lesson's position in the declared sequence
	 * (`lessonSequence.ts`), or 0 for a card belonging to no lesson.
	 * Persisted per card; `migrateState` converts older blobs onto the
	 * current sequence at load, so no consumer re-interprets it.
	 */
	lessonNumber: number;
	/**
	 * Class of the consonant shown via `symbolCharacter`, for glyph color-coding.
	 * Deliberately omitted on the "class" property card itself — that card is
	 * the retrieval test for this exact fact, so it must render with no color hint.
	 */
	consonantClass?: string;
}

// --- Quiz Types ---

export type QuizMode = "multipleChoice" | "flashcard";

export interface QuizCard {
	card: SrsCard;
	mode: QuizMode;
}

export interface QuizResult {
	cardId: string;
	rating: RecallRating;
	responseTimeMs: number;
	timestamp: string;
}

// --- Session Types ---

export interface LessonProgress {
	lessonNumber: number;
	startedAt: string;
	completedAt: string | null;
	graduatedCardIds: string[];
	pendingCardIds: string[];
}

export interface ReviewSession {
	id: string;
	startedAt: string;
	completedAt: string | null;
	results: QuizResult[];
}

export interface SessionSummary {
	sessionId: string;
	completedAt: string;
	type:
		| "lesson"
		| "review"
		| "mixed"
		| "vocab-lesson"
		| "vocab-review"
		| "grammar-lesson"
		| "grammar-review"
		| "sentence-lesson"
		| "sentence-review";
	durationMs: number;
	totalCards: number;
	correctCount: number;
	incorrectCount: number;
	accuracy: number;
	newCardsGraduated: number;
}

// --- Storage State ---

/**
 * User-adjustable overrides for ApprenticeService's backpressure caps.
 * Optional on LearnerState — when absent, the repository layer falls back to
 * ApprenticeService's DEFAULT_APPRENTICE_LIMITS.
 */
export interface ApprenticeLimits {
	general: number;
	script: number;
	sentence: number;
}

/**
 * Tracks script content that `reconcileCards()` backfilled into an
 * already-completed lesson (e.g. a symbol category wired up after the
 * learner finished that lesson) so the UI can walk them through a one-time
 * catch-up intro before those cards show up cold in review.
 */
export interface PendingCatchUp {
	/** Position in the declared sequence — see `PropertyCard.lessonNumber`. */
	lessonNumber: number;
	cardIds: string[];
}

/** A mnemonic the learner wrote themselves. */
export interface CustomMnemonic {
	text: string;
	updatedAt: string;
}

/** A word the learner added to the vocabulary list themselves. */
export interface CustomWord {
	thai: string;
	english: string;
	romanization: string;
	/** Free text such as "noun"; empty when not given. */
	wordClass: string;
	/**
	 * The frequency rank this word is treated as having, which decides when
	 * it is introduced. `null` means as soon as its letters have been taught.
	 */
	rank: number | null;
	updatedAt: string;
}

/** Persisted cards of drilled items, by pool and card id. */
export type DrillCards = Partial<
	Record<
		CardPool,
		Record<string, PropertyCard | VocabularyCard | GrammarCard | SentenceCard>
	>
>;

export interface LearnerState {
	/**
	 * Positions in the declared sequence (`lessonSequence.ts`). Together with
	 * `currentLesson`, each card's `lessonNumber` and each pending catch-up's
	 * `lessonNumber`, these are the persisted lesson-identity stores of
	 * CONTEXT.md Rule 1; `migrateState` converts all of them in one pass.
	 */
	completedLessons: number[];
	currentLesson: number | null;
	cards: Record<string, PropertyCard>;
	vocabCards: Record<string, VocabularyCard>;
	grammarCards: Record<string, GrammarCard>;
	sentenceCards: Record<string, SentenceCard>;
	sessionHistory: SessionSummary[];
	achievements: string[];
	apprenticeLimits?: ApprenticeLimits;
	/**
	 * How many cards one review sitting runs, for every pool. Absent on
	 * any state written before the setting existed, and read as
	 * `DEFAULT_REVIEW_BATCH_SIZE` there.
	 */
	reviewBatchSize?: number;
	pendingCatchUps?: PendingCatchUp[];
	/** The learner's own mnemonics, by item key (`domain/study/itemKey.ts`). */
	customMnemonics?: Record<string, CustomMnemonic>;
	/** Separate schedules for drilled items; see `DrillService`. */
	drills?: DrillCards;
	/** Words the learner added from the dictionary: Thai → when. */
	myWords?: Record<string, string>;
	/** Words the learner wrote into the vocabulary list, by Thai spelling. */
	customWords?: Record<string, CustomWord>;
	/**
	 * Which identity space the lesson stores above are written in.
	 *
	 * Absent means the legacy space — every state written before the sequence
	 * first changed shape. `migrateLessonIdentity` converts those once and
	 * stamps this, which is what stops a second load converting an
	 * already-converted state again. See `LESSON_IDENTITY_EPOCH`.
	 */
	lessonEpoch?: number;
}

/**
 * The identity space lesson numbers are written in today.
 *
 * Stamped on every state this app writes. Absent means the legacy space — a
 * blob written before the sequence first changed shape — which is the one and
 * only signal `migrateLessonIdentity` has that a conversion is owed.
 */
export const LESSON_IDENTITY_EPOCH = 1;

export const INITIAL_LEARNER_STATE: LearnerState = {
	completedLessons: [],
	currentLesson: null,
	cards: {},
	vocabCards: {},
	grammarCards: {},
	sentenceCards: {},
	sessionHistory: [],
	achievements: [],
	lessonEpoch: LESSON_IDENTITY_EPOCH,
};
