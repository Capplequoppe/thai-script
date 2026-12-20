import { useMemo } from "react";
import type { GrammarCard } from "../../domain/grammar/types";
import type { SentenceProperty } from "../../domain/sentence/types";
import type { CardPool } from "../../domain/shared/CardPool";
import { SrsStage } from "../../domain/srs/value-objects/SrsStage";
import { itemKeyOfCardId, itemOfKey } from "../../domain/study/itemKey";
import type { VocabProperty } from "../../domain/vocabulary/types";
import { VOCAB_PROPERTY_LABELS } from "../utils/propertyLabels";
import { useApp } from "./useApp";

export const STAGE_ORDER = [
	"Apprentice",
	"Guru",
	"Master",
	"Enlightened",
	"Burned",
] as const;

export const CARD_POOL_ORDER: CardPool[] = [
	"script",
	"vocab",
	"grammar",
	"sentence",
];

export const POOL_TITLES: Record<CardPool, string> = {
	script: "Script",
	vocab: "Vocabulary",
	grammar: "Grammar",
	sentence: "Sentences",
};

const SCRIPT_PROPERTY_LABELS = (property: string): string => property;

const GRAMMAR_PROPERTY_LABELS: Record<GrammarCard["property"], string> = {
	recognition: "Recognition",
	application: "Application",
};

const SENTENCE_PROPERTY_LABELS: Record<SentenceProperty, string> = {
	listeningComprehension: "Listening",
	readingComprehension: "Reading",
	sentenceBuilding: "Sentence Building",
	selfValidation: "Self Check",
};

/** The learner-facing name of one card's property within its pool. */
export function propertyLabelForPool(
	pool: CardPool,
	property: string,
	scriptLabel: (property: string) => string = SCRIPT_PROPERTY_LABELS,
): string {
	if (pool === "script") return scriptLabel(property);
	if (pool === "vocab")
		return VOCAB_PROPERTY_LABELS[property as VocabProperty] ?? property;
	if (pool === "grammar")
		return (
			GRAMMAR_PROPERTY_LABELS[property as GrammarCard["property"]] ?? property
		);
	return SENTENCE_PROPERTY_LABELS[property as SentenceProperty] ?? property;
}

export interface StageCard {
	id: string;
	property: string;
	srs: {
		learningStep: number | null;
		interval: number;
		nextReviewDate: string;
	};
}

/** One learnable thing — a symbol, word, sentence or grammar point — and all its cards. */
export interface StageItem {
	key: string;
	pool: CardPool;
	label: string;
	sub?: string;
	isThai: boolean;
	cards: StageCard[];
}

/** The stage an item is shown at: that of its furthest card. */
export function representativeStage(cards: StageCard[]): SrsStage {
	if (cards.length === 0) return SrsStage.APPRENTICE;
	const stages = cards.map((c) =>
		SrsStage.fromScheduleData(c.srs.learningStep, c.srs.interval),
	);
	return stages.reduce((best, current) =>
		STAGE_ORDER.indexOf(current.name as (typeof STAGE_ORDER)[number]) >
		STAGE_ORDER.indexOf(best.name as (typeof STAGE_ORDER)[number])
			? current
			: best,
	);
}

/** Waiting for review: some card not burned is due at `now`. */
export function isItemDue(item: StageItem, now: number): boolean {
	return item.cards.some(
		(card) =>
			!SrsStage.fromScheduleData(card.srs.learningStep, card.srs.interval)
				.isBurned && new Date(card.srs.nextReviewDate).getTime() <= now,
	);
}

export type StageGroups = Record<CardPool, Map<string, StageItem>>;

/**
 * Every learned item, grouped by item rather than by card, per pool. The
 * one place those groupings are built, shared by the progress tiles and the
 * stage lists so the numbers on one always match the other.
 */
export function useStageGroups(): StageGroups {
	const { state, lesson, vocab } = useApp();

	// biome-ignore lint/correctness/useExhaustiveDependencies: lesson is a stable service; completedLessons/cards changing drives re-computation
	const script = useMemo(() => {
		const labels = new Map<string, string>();
		for (const lessonNum of [...state.completedLessons].sort((a, b) => a - b)) {
			const summary = lesson.getScriptSummary(lessonNum);
			for (const s of [
				...summary.consonants,
				...summary.vowels,
				...summary.toneMarks,
			]) {
				labels.set(s.character, s.name);
			}
		}
		const groups = new Map<string, StageItem>();
		for (const card of Object.values(state.cards)) {
			// By item, not `symbolCharacter`: listening cards carry none.
			const key = card.symbolCharacter || itemOfKey(itemKeyOfCardId(card.id));
			const existing = groups.get(key);
			if (existing) {
				existing.cards.push(card);
				continue;
			}
			const isToneRule = key.startsWith("tone-");
			groups.set(key, {
				key,
				pool: "script",
				label: isToneRule ? card.question : key,
				sub: isToneRule ? "Tone rule" : labels.get(key),
				isThai: !isToneRule,
				cards: [card],
			});
		}
		return groups;
	}, [state.completedLessons, state.cards]);

	const vocabGroups = useMemo(() => {
		const entries = vocab.getLearnedEntries();
		const labels = new Map(entries.map((e) => [e.thai, e.english]));
		const groups = new Map<string, StageItem>();
		for (const card of Object.values(state.vocabCards)) {
			// By item, not `promptWord`: that is English on some cards.
			const thai = itemOfKey(itemKeyOfCardId(card.id));
			const existing = groups.get(thai);
			if (existing) {
				existing.cards.push(card);
				continue;
			}
			groups.set(thai, {
				key: thai,
				pool: "vocab",
				label: thai,
				sub: labels.get(thai),
				isThai: true,
				cards: [card],
			});
		}
		return groups;
	}, [vocab, state.vocabCards]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: lesson is a stable service; grammarCards changing drives re-computation
	const grammar = useMemo(() => {
		const groups = new Map<string, StageItem>();
		for (const card of Object.values(state.grammarCards)) {
			const existing = groups.get(card.grammarId);
			if (existing) {
				existing.cards.push(card);
				continue;
			}
			const entry = lesson.getGrammarEntry(card.grammarId);
			groups.set(card.grammarId, {
				key: card.grammarId,
				pool: "grammar",
				label: entry?.title ?? card.grammarId,
				sub: entry?.pattern,
				isThai: false,
				cards: [card],
			});
		}
		return groups;
	}, [state.grammarCards]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: lesson is a stable service; sentenceCards changing drives re-computation
	const sentence = useMemo(() => {
		const groups = new Map<string, StageItem>();
		for (const card of Object.values(state.sentenceCards)) {
			const existing = groups.get(card.sentenceId);
			if (existing) {
				existing.cards.push(card);
				continue;
			}
			const entry = lesson.getSentenceEntry(card.sentenceId);
			groups.set(card.sentenceId, {
				key: card.sentenceId,
				pool: "sentence",
				label: entry?.thai ?? card.sentenceId,
				sub: entry?.english,
				isThai: true,
				cards: [card],
			});
		}
		return groups;
	}, [state.sentenceCards]);

	return useMemo(
		() => ({ script, vocab: vocabGroups, grammar, sentence }),
		[script, vocabGroups, grammar, sentence],
	);
}
