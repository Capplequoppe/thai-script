import type { CardRepository } from "../../domain/ports/CardRepository";
import type { CardPool } from "../../domain/shared/CardPool";
import type { ReviewableCard } from "../../domain/srs/entities/ReviewableCard";
import type { SrsStage } from "../../domain/srs/value-objects/SrsStage";

export class ManageItemsUseCase {
	constructor(private readonly cardRepo: CardRepository) {}

	overrideCardStage(id: string, pool: CardPool, targetStage: SrsStage): void {
		const card = this.cardRepo.findById(id, pool);
		if (!card) return;
		card.overrideStage(targetStage);
		this.cardRepo.save(card);
	}

	/**
	 * Moves many cards to one stage in a single write. A bulk pass must not
	 * save card by card: each save rewrites the whole learner state, and a
	 * few hundred items is thousands of cards.
	 */
	overrideCardsStage(
		cards: readonly { id: string; pool: CardPool }[],
		targetStage: SrsStage,
	): void {
		// One read per pool: `findById` reloads the whole state each call.
		const wanted = new Set(cards.map(({ id, pool }) => `${pool}\u0000${id}`));
		const pools = new Set(cards.map(({ pool }) => pool));
		const changed: ReviewableCard[] = [];
		for (const pool of pools) {
			for (const card of this.cardRepo.findAll(pool)) {
				if (!wanted.has(`${pool}\u0000${card.id}`)) continue;
				card.overrideStage(targetStage);
				changed.push(card);
			}
		}
		this.cardRepo.saveAll(changed);
	}

	/** Makes a card due `minutes` from now, whatever its schedule said. */
	scheduleCard(
		id: string,
		pool: CardPool,
		minutes: number,
		now: Date = new Date(),
	): void {
		const card = this.cardRepo.findById(id, pool);
		if (!card) return;
		card.reschedule(new Date(now.getTime() + minutes * 60_000).toISOString());
		this.cardRepo.save(card);
	}
}
