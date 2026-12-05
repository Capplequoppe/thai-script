import type { CardRepository } from "../ports/CardRepository";
import type { LearnerStateRepository } from "../ports/LearnerStateRepository";
import type { ActiveReviewSession } from "../session/services/ReviewService";
import { CardPools } from "../shared/CardPool";
import type { RecallRating, SessionSummary } from "../shared/types";
import type { ReviewableCard } from "../srs/entities/ReviewableCard";
import { RecallRating as Rating } from "../srs/value-objects/RecallRating";
import { itemKeyOfCardId, poolOfItemKey } from "./itemKey";

export interface StudyItem {
	key: string;
	cards: ReviewableCard[];
	/** Times its cards have been failed in normal reviews. */
	lapses: number;
}

function groupByItem(cards: ReviewableCard[]): StudyItem[] {
	const items = new Map<string, StudyItem>();
	for (const card of cards) {
		const key = itemKeyOfCardId(card.id);
		const item = items.get(key) ?? { key, cards: [], lapses: 0 };
		item.cards.push(card);
		item.lapses += card.schedule.lapseCount;
		items.set(key, item);
	}
	return [...items.values()];
}

function shuffle<T>(list: T[]): T[] {
	for (let i = list.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[list[i], list[j]] = [list[j] as T, list[i] as T];
	}
	return list;
}

/**
 * Extra practice for hard items. A drilled item gets copies of its cards on a
 * schedule of their own, starting from zero, in a repository of their own — so
 * nothing answered here can move the item's normal schedule, and the other way
 * round.
 */
export class DrillService {
	constructor(
		private readonly cards: CardRepository,
		private readonly drills: CardRepository,
		private readonly stateRepo: LearnerStateRepository,
	) {}

	private all(repo: CardRepository): ReviewableCard[] {
		return CardPools.all().flatMap((pool) => repo.findAll(pool));
	}

	private cardsOf(repo: CardRepository, key: string): ReviewableCard[] {
		return repo
			.findAll(poolOfItemKey(key))
			.filter((card) => itemKeyOfCardId(card.id) === key);
	}

	isDrilled(key: string): boolean {
		return this.cardsOf(this.drills, key).length > 0;
	}

	/** Only something already learned has cards to drill. */
	canDrill(key: string): boolean {
		return this.cardsOf(this.cards, key).length > 0;
	}

	/** Starts drilling an item. An item already being drilled keeps its progress. */
	flag(key: string, now: string = new Date().toISOString()): boolean {
		if (this.isDrilled(key)) return true;
		const copies = this.cardsOf(this.cards, key);
		for (const copy of copies) copy.restart(now);
		this.drills.saveAll(copies);
		return copies.length > 0;
	}

	/** Stops drilling and forgets the drill progress. */
	unflag(key: string): void {
		for (const card of this.cardsOf(this.drills, key)) {
			this.drills.remove(card.id, card.pool);
		}
	}

	/** Burning every card of an item retires it, drill included. */
	endIfBurned(key: string): void {
		const cards = this.cardsOf(this.cards, key);
		if (cards.length > 0 && cards.every((card) => card.schedule.isBurned)) {
			this.unflag(key);
		}
	}

	getDrilledItems(): StudyItem[] {
		return groupByItem(this.all(this.drills));
	}

	/** Every learned item, the most often failed first. */
	getLearnedItems(): StudyItem[] {
		return groupByItem(this.all(this.cards)).sort(
			(a, b) => b.lapses - a.lapses,
		);
	}

	private due(now: string): ReviewableCard[] {
		return this.all(this.drills)
			.filter((card) => card.isDue(now))
			.sort((a, b) =>
				a.schedule.nextReviewDate.localeCompare(b.schedule.nextReviewDate),
			);
	}

	getDueCount(now: string = new Date().toISOString()): number {
		return this.due(now).length;
	}

	startSession(
		maxCards?: number,
		now: string = new Date().toISOString(),
	): ActiveReviewSession {
		const selected = this.due(now).slice(
			0,
			maxCards ?? this.stateRepo.getReviewBatchSize(),
		);
		return {
			id: crypto.randomUUID(),
			cards: shuffle(
				selected.map((card) => ({
					card,
					mode:
						card.schedule.learningStep === null
							? ("flashcard" as const)
							: ("multipleChoice" as const),
				})),
			),
			startedAt: now,
			results: [],
		};
	}

	/** Returns the new stage name, or "" if the item stopped being drilled mid-session. */
	recordReview(
		cardId: string,
		rating: RecallRating,
		now: string = new Date().toISOString(),
	): string {
		const card = this.all(this.drills).find((c) => c.id === cardId);
		if (!card) return "";
		card.recordReview(Rating.fromRaw(rating), now);
		this.drills.save(card);
		return card.schedule.stage.name;
	}

	/** Not added to session history: drills are extra practice, not reviews. */
	endSession(
		session: ActiveReviewSession,
		now: string = new Date().toISOString(),
	): SessionSummary {
		const total = session.results.length;
		const correct = session.results.filter((r) => r.rating >= 3).length;
		return {
			sessionId: session.id,
			completedAt: now,
			type: "review",
			durationMs:
				new Date(now).getTime() - new Date(session.startedAt).getTime(),
			totalCards: total,
			correctCount: correct,
			incorrectCount: total - correct,
			accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
			newCardsGraduated: 0,
		};
	}
}
