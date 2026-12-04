import type { CardRepository } from "../ports/CardRepository";
import { type CardPool, CardPools } from "../shared/CardPool";
import type { ReviewableCard } from "../srs/entities/ReviewableCard";
import type { SrsDataDTO } from "../srs/value-objects/SrsSchedule";

/**
 * Coming back after a long break.
 *
 * A month away leaves every card due at once, most of them half forgotten and
 * many still scheduled as if they were known for weeks. Reviewing that as one
 * heap is hopeless, and resetting throws away everything that did stick. This
 * deals the heap out as a daily dose, foundations first, and can pull long
 * intervals back so a remembered card is checked again soon.
 *
 * Nothing is deleted: ease, repetitions and lapses stay, and the schedules as
 * they were are kept so the whole thing can be undone.
 */
export interface RecoveryOptions {
	/** How many backlog cards become due on each day of the plan. */
	readonly perDay: number;
	/** Pull intervals longer than a fresh Guru card's back to that length. */
	readonly soften: boolean;
}

interface RecoveryEntry {
	readonly id: string;
	readonly pool: CardPool;
	readonly before: SrsDataDTO;
	readonly after: SrsDataDTO;
}

export interface RecoverySnapshot {
	readonly entries: readonly RecoveryEntry[];
}

export function isRecoverySnapshot(
	value: unknown,
): value is RecoverySnapshot | null {
	if (value === null) return true;
	return (
		typeof value === "object" &&
		Array.isArray((value as RecoverySnapshot).entries)
	);
}

/** Where the undo copy lives. A `JsonStore` satisfies it. */
export interface RecoverySnapshotStore {
	load():
		| { readonly status: "empty" | "corrupt" }
		| { readonly status: "ok"; readonly value: RecoverySnapshot | null };
	save(value: RecoverySnapshot | null): { readonly status: "ok" | "failed" };
}

export interface RecoveryStatus {
	/** Planned cards whose day has not arrived yet. */
	readonly waiting: number;
	/** When the last dose arrives. */
	readonly lastDose: string;
}

const DAY_MS = 86_400_000;

/** Whether a card still sits exactly where the plan put it. */
function untouched(card: ReviewableCard, entry: RecoveryEntry): boolean {
	const now = card.schedule.toDTO();
	return (
		now.nextReviewDate === entry.after.nextReviewDate &&
		now.lastReviewDate === entry.after.lastReviewDate &&
		now.interval === entry.after.interval &&
		now.learningStep === entry.after.learningStep
	);
}

const keyOf = (pool: CardPool, id: string) => `${pool}\n${id}`;

export class RecoveryService {
	constructor(
		private readonly cardRepo: CardRepository,
		private readonly snapshots: RecoverySnapshotStore,
		/** Place of a card within its pool's course; lower is relearned first. */
		private readonly courseOrder: (card: ReviewableCard) => number,
	) {}

	/** Overdue cards, in the order a plan would bring them back. */
	private backlog(now: string): ReviewableCard[] {
		// `CardPools.all()` is already foundation order: script, then the
		// words written in it, then grammar, then sentences made of both.
		return CardPools.all().flatMap((pool) =>
			this.cardRepo
				.findDue(now, pool)
				.filter((card) => !card.schedule.isBurned)
				.sort(
					(a, b) =>
						this.courseOrder(a) - this.courseOrder(b) ||
						a.id.localeCompare(b.id),
				),
		);
	}

	countOverdue(now: string = new Date().toISOString()): number {
		return this.backlog(now).length;
	}

	private entries(): readonly RecoveryEntry[] {
		const loaded = this.snapshots.load();
		return loaded.status === "ok" ? (loaded.value?.entries ?? []) : [];
	}

	/** Entries whose card is still where the plan left it. */
	private live(): Array<{ entry: RecoveryEntry; card: ReviewableCard }> {
		const byPool = new Map(
			CardPools.all().map((pool) => [
				pool,
				new Map(this.cardRepo.findAll(pool).map((card) => [card.id, card])),
			]),
		);
		return this.entries().flatMap((entry) => {
			const card = byPool.get(entry.pool)?.get(entry.id);
			return card && untouched(card, entry) ? [{ entry, card }] : [];
		});
	}

	/**
	 * Deals the current backlog out over the coming days.
	 *
	 * @returns how many cards were scheduled.
	 * @throws when the undo copy cannot be saved; no card is changed then.
	 */
	apply(
		options: RecoveryOptions,
		now: string = new Date().toISOString(),
	): number {
		const perDay = Math.max(1, Math.floor(options.perDay));
		const backlog = this.backlog(now);
		if (backlog.length === 0) return 0;

		// An earlier plan's untouched cards keep their *original* schedule as
		// the thing to undo to, whether or not this plan moves them again.
		const earlier = new Map(
			this.live().map(({ entry }) => [keyOf(entry.pool, entry.id), entry]),
		);

		const planned = backlog.map((card, index) => {
			const key = keyOf(card.pool, card.id);
			const before = earlier.get(key)?.before ?? card.schedule.toDTO();
			const dueDate = new Date(
				Date.parse(now) + Math.floor(index / perDay) * DAY_MS,
			).toISOString();
			card.defer(dueDate, options.soften);
			earlier.delete(key);
			return {
				card,
				entry: {
					id: card.id,
					pool: card.pool,
					before,
					after: card.schedule.toDTO(),
				},
			};
		});

		// The undo copy goes first: if storage is full, refuse the whole plan
		// rather than make a change that cannot be taken back.
		const saved = this.snapshots.save({
			entries: [...earlier.values(), ...planned.map((p) => p.entry)],
		});
		if (saved.status !== "ok") {
			throw new Error(
				"Could not save the undo copy, so nothing was changed. Browser storage may be full.",
			);
		}
		this.cardRepo.saveAll(planned.map((p) => p.card));
		return planned.length;
	}

	status(now: string = new Date().toISOString()): RecoveryStatus | null {
		const live = this.live();
		if (live.length === 0) return null;
		const dates = live.map(({ entry }) => entry.after.nextReviewDate).sort();
		return {
			waiting: dates.filter((date) => Date.parse(date) > Date.parse(now))
				.length,
			lastDose: dates[dates.length - 1] as string,
		};
	}

	/** Puts back every schedule the learner has not reviewed since. */
	undo(): { restored: number; kept: number } {
		const total = this.entries().length;
		const restored = this.live().map(({ entry, card }) => {
			card.restoreSchedule(entry.before);
			return card;
		});
		this.cardRepo.saveAll(restored);
		this.snapshots.save(null);
		return { restored: restored.length, kept: total - restored.length };
	}
}
