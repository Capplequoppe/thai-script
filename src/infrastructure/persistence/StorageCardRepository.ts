import { GrammarReviewCard } from "../../domain/grammar/entities/GrammarReviewCard";
import type { GrammarCard } from "../../domain/grammar/types";
import type { CardRepository } from "../../domain/ports/CardRepository";
import { ScriptPropertyCard } from "../../domain/script/entities/ScriptPropertyCard";
import { SentenceReviewCard } from "../../domain/sentence/entities/SentenceReviewCard";
import type { SentenceCard } from "../../domain/sentence/types";
import type { CardPool } from "../../domain/shared/CardPool";
import type { LearnerState, PropertyCard } from "../../domain/shared/types";
import type { ReviewableCard } from "../../domain/srs/entities/ReviewableCard";
import { VocabCard } from "../../domain/vocabulary/entities/VocabCard";
import type { VocabularyCard } from "../../domain/vocabulary/types";
import type { IStorage } from "./Storage";

function getCardsDict(
	state: LearnerState,
	pool: CardPool,
): Record<string, PropertyCard | VocabularyCard | GrammarCard | SentenceCard> {
	switch (pool) {
		case "script":
			return state.cards;
		case "vocab":
			return state.vocabCards;
		case "grammar":
			return state.grammarCards;
		case "sentence":
			return state.sentenceCards;
	}
}

type CardDict = ReturnType<typeof getCardsDict>;

/** Where drilled items' cards live, apart from the normal ones. */
export function getDrillDict(state: LearnerState, pool: CardPool): CardDict {
	state.drills ??= {};
	state.drills[pool] ??= {};
	return state.drills[pool] as CardDict;
}

function toDomain(pool: CardPool, raw: unknown): ReviewableCard {
	switch (pool) {
		case "script":
			return ScriptPropertyCard.fromDTO(
				raw as ReturnType<ScriptPropertyCard["toDTO"]>,
			);
		case "vocab":
			return VocabCard.fromDTO(raw as ReturnType<VocabCard["toDTO"]>);
		case "grammar":
			return GrammarReviewCard.fromDTO(
				raw as ReturnType<GrammarReviewCard["toDTO"]>,
			);
		case "sentence":
			return SentenceReviewCard.fromDTO(
				raw as ReturnType<SentenceReviewCard["toDTO"]>,
			);
	}
}

function cardToDTO(
	card: ReviewableCard,
): PropertyCard | VocabularyCard | GrammarCard | SentenceCard {
	if (card instanceof ScriptPropertyCard) return card.toDTO() as PropertyCard;
	if (card instanceof VocabCard) return card.toDTO() as VocabularyCard;
	if (card instanceof GrammarReviewCard) return card.toDTO() as GrammarCard;
	if (card instanceof SentenceReviewCard) return card.toDTO() as SentenceCard;
	throw new Error(`Unknown card type: ${card.pool}`);
}

export class StorageCardRepository implements CardRepository {
	constructor(
		private readonly storage: IStorage,
		private readonly dictOf: (
			state: LearnerState,
			pool: CardPool,
		) => CardDict = getCardsDict,
	) {}

	findById(id: string, pool: CardPool): ReviewableCard | null {
		const state = this.storage.load();
		const dict = this.dictOf(state, pool);
		const raw = dict[id];
		if (!raw) return null;
		return toDomain(pool, raw);
	}

	findDue(now: string, pool: CardPool): ReviewableCard[] {
		return this.findAll(pool).filter((card) => card.isDue(now));
	}

	findAll(pool: CardPool): ReviewableCard[] {
		const state = this.storage.load();
		const dict = this.dictOf(state, pool);
		return Object.values(dict).map((raw) => toDomain(pool, raw));
	}

	save(card: ReviewableCard): void {
		const state = this.storage.load();
		this.assignToState(state, card);
		this.storage.save(state);
	}

	saveAll(cards: ReviewableCard[]): void {
		if (cards.length === 0) return;
		const state = this.storage.load();
		for (const card of cards) {
			this.assignToState(state, card);
		}
		this.storage.save(state);
	}

	remove(id: string, pool: CardPool): void {
		const state = this.storage.load();
		const dict = this.dictOf(state, pool);
		delete dict[id];
		this.storage.save(state);
	}

	private assignToState(state: LearnerState, card: ReviewableCard): void {
		const pool = card.pool;
		const dto = cardToDTO(card);
		this.dictOf(state, pool)[card.id] = dto;
	}
}
