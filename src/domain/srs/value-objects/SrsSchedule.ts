import { EaseFactor } from "./EaseFactor";
import type { RecallRating } from "./RecallRating";
import { SrsStage } from "./SrsStage";

export interface SrsDataDTO {
	easeFactor: number;
	interval: number;
	repetitions: number;
	learningStep: number | null;
	nextReviewDate: string;
	lastReviewDate: string | null;
	lapseCount?: number;
}

const LEARNING_STEPS_MINUTES = [0, 10, 60, 480] as const;
const RELEARNING_STEPS_MINUTES = [0, 10, 60] as const;
export const SENTENCE_LEARNING_STEPS = [0, 10] as const;
const GRADUATING_INTERVAL_MINUTES = 2880;
/**
 * Where an Easy answer on a card still in learning graduates it to: a week,
 * not the two days of an ordinary graduation. Easy says the card was shown
 * far too early, so it skips the ladder and most of the early intervals.
 */
const EASY_GRADUATING_INTERVAL_MINUTES = 10080;
const MAX_INTERVAL_MINUTES = 259200;
/**
 * What each answer on an already-graduated card says about *when* the review
 * landed, and so how far the next one moves — the one rule behind the
 * multipliers below:
 *
 *  - Hard: the answer was reached by straining recall, so the review came
 *    exactly when it should. Normal progression: the interval grows by the
 *    ease factor and the ease is left alone.
 *  - Good: it came too early. Grow further, and nudge the ease up.
 *  - Easy: it came far too early. Grow a lot, and raise the ease with it.
 *  - Wrong: it came too late. Back to a short interval and a lower ease, so
 *    the intervals that follow are shorter too.
 *  - Again: forgotten. The same, and harder.
 */
const GOOD_GROWTH = 1.5;
const EASY_GROWTH = 3;

/**
 * A lapse (Again/Wrong) on an already-graduated card no longer drops it back
 * into the multi-step relearning ladder — that required 2-3 more correct
 * answers in a row (and a slow-but-correct "Hard" answer didn't even advance
 * the ladder, a gap since closed: Hard now moves on like any correct answer), turning one mistake into many repeated reviews of the same
 * item. Instead it stays graduated with a short-but-real interval: one
 * correct answer next time is enough, and normal ease-based growth resumes
 * from there.
 */
export const LAPSE_RECOVERY_INTERVAL_MINUTES = 240; // 4 hours

function addMinutesToIso(iso: string, minutes: number): string {
	const d = new Date(iso);
	return new Date(d.getTime() + minutes * 60_000).toISOString();
}

export class SrsSchedule {
	private constructor(
		readonly easeFactor: EaseFactor,
		readonly interval: number,
		readonly repetitions: number,
		readonly learningStep: number | null,
		readonly nextReviewDate: string,
		readonly lastReviewDate: string | null,
		readonly lapseCount: number,
		private readonly learningSteps: readonly number[] = LEARNING_STEPS_MINUTES,
		private readonly relearningSteps: readonly number[] = RELEARNING_STEPS_MINUTES,
	) {}

	get stage(): SrsStage {
		return SrsStage.fromScheduleData(this.learningStep, this.interval);
	}

	get isBurned(): boolean {
		return this.stage.isBurned;
	}

	get isInLearning(): boolean {
		return this.learningStep !== null;
	}

	private get activeSteps(): readonly number[] {
		return this.lapseCount > 0 ? this.relearningSteps : this.learningSteps;
	}

	isDue(now: string): boolean {
		if (this.isBurned) return false;
		return new Date(this.nextReviewDate) <= new Date(now);
	}

	applyReview(rating: RecallRating, now: string): SrsSchedule {
		if (this.isInLearning) return this.handleLearningPhase(rating, now);
		return this.handleGraduatedPhase(rating, now);
	}

	resurrect(now?: string): SrsSchedule {
		const currentTime = now ?? new Date().toISOString();
		return new SrsSchedule(
			this.easeFactor,
			GRADUATING_INTERVAL_MINUTES,
			this.repetitions,
			null,
			addMinutesToIso(currentTime, GRADUATING_INTERVAL_MINUTES),
			currentTime,
			this.lapseCount,
			this.learningSteps,
			this.relearningSteps,
		);
	}

	/**
	 * The same card, asked at another time. With `soften`, a graduated card
	 * scheduled further out than a fresh graduate is brought back to that
	 * interval, so the next correct answer re-proves it from there instead of
	 * multiplying a pre-break interval. A card still in learning keeps its
	 * step.
	 */
	deferred(dueDate: string, soften: boolean): SrsSchedule {
		const interval =
			soften && !this.isInLearning
				? Math.min(this.interval, GRADUATING_INTERVAL_MINUTES)
				: this.interval;
		return new SrsSchedule(
			this.easeFactor,
			interval,
			this.repetitions,
			this.learningStep,
			dueDate,
			this.lastReviewDate,
			this.lapseCount,
			this.learningSteps,
			this.relearningSteps,
		);
	}

	/**
	 * Due at a time the learner picked. A burned card is never asked, so
	 * picking a time for one brings it back just below that stage.
	 */
	rescheduled(dueDate: string): SrsSchedule {
		const next = this.deferred(dueDate, false);
		if (!next.isBurned) return next;
		return next.restored({
			...next.toDTO(),
			interval: SrsStage.ENLIGHTENED_THRESHOLD - 1,
		});
	}

	/** This card's step ladders, with a previously saved schedule on them. */
	restored(data: SrsDataDTO): SrsSchedule {
		return SrsSchedule.fromDTO(data, this.learningSteps, this.relearningSteps);
	}

	overrideStage(targetStage: SrsStage, now?: string): SrsSchedule {
		const currentTime = now ?? new Date().toISOString();

		// Demotions (Apprentice, Guru) set nextReviewDate to now so the card is immediately due.
		// Promotions (Master, Enlightened, Burned) set nextReviewDate in the future.
		if (targetStage === SrsStage.APPRENTICE) {
			return new SrsSchedule(
				this.easeFactor,
				this.activeSteps[1],
				this.repetitions,
				1,
				currentTime,
				this.lastReviewDate,
				this.lapseCount,
				this.learningSteps,
				this.relearningSteps,
			);
		}

		if (targetStage === SrsStage.GURU) {
			return new SrsSchedule(
				this.easeFactor,
				GRADUATING_INTERVAL_MINUTES,
				this.repetitions,
				null,
				currentTime,
				this.lastReviewDate,
				this.lapseCount,
				this.learningSteps,
				this.relearningSteps,
			);
		}

		if (targetStage === SrsStage.MASTER) {
			const interval = SrsStage.GURU_THRESHOLD;
			return new SrsSchedule(
				this.easeFactor,
				interval,
				this.repetitions,
				null,
				addMinutesToIso(currentTime, interval),
				this.lastReviewDate,
				this.lapseCount,
				this.learningSteps,
				this.relearningSteps,
			);
		}

		if (targetStage === SrsStage.ENLIGHTENED) {
			const interval = SrsStage.MASTER_THRESHOLD;
			return new SrsSchedule(
				this.easeFactor,
				interval,
				this.repetitions,
				null,
				addMinutesToIso(currentTime, interval),
				this.lastReviewDate,
				this.lapseCount,
				this.learningSteps,
				this.relearningSteps,
			);
		}

		if (targetStage === SrsStage.BURNED) {
			const interval = SrsStage.ENLIGHTENED_THRESHOLD;
			return new SrsSchedule(
				this.easeFactor,
				interval,
				this.repetitions,
				null,
				addMinutesToIso(currentTime, interval),
				this.lastReviewDate,
				this.lapseCount,
				this.learningSteps,
				this.relearningSteps,
			);
		}

		throw new Error(`Unhandled stage: ${targetStage.name}`);
	}

	static initial(
		now?: string,
		learningSteps: readonly number[] = LEARNING_STEPS_MINUTES,
		relearningSteps: readonly number[] = RELEARNING_STEPS_MINUTES,
		startStep = 1,
	): SrsSchedule {
		const currentTime = now ?? new Date().toISOString();
		return new SrsSchedule(
			EaseFactor.default(),
			learningSteps[startStep] ?? 0,
			0,
			startStep,
			addMinutesToIso(currentTime, learningSteps[startStep] ?? 0),
			null,
			0,
			learningSteps,
			relearningSteps,
		);
	}

	/** A brand new schedule on this card's own step ladders, due immediately. */
	restarted(now?: string): SrsSchedule {
		return SrsSchedule.initial(
			now,
			this.learningSteps,
			this.relearningSteps,
			0,
		);
	}

	toDTO(): SrsDataDTO {
		return {
			easeFactor: this.easeFactor.value,
			interval: this.interval,
			repetitions: this.repetitions,
			learningStep: this.learningStep,
			nextReviewDate: this.nextReviewDate,
			lastReviewDate: this.lastReviewDate,
			lapseCount: this.lapseCount,
		};
	}

	static fromDTO(
		dto: SrsDataDTO,
		learningSteps: readonly number[] = LEARNING_STEPS_MINUTES,
		relearningSteps: readonly number[] = RELEARNING_STEPS_MINUTES,
	): SrsSchedule {
		return new SrsSchedule(
			EaseFactor.create(dto.easeFactor),
			dto.interval,
			dto.repetitions,
			dto.learningStep,
			dto.nextReviewDate,
			dto.lastReviewDate,
			dto.lapseCount ?? 0,
			learningSteps,
			relearningSteps,
		);
	}

	private handleLearningPhase(rating: RecallRating, now: string): SrsSchedule {
		const step = this.learningStep as number;
		const steps = this.activeSteps;
		const lastStep = steps.length - 1;
		let newStep: number;

		switch (rating.value) {
			case 1:
				newStep = 0;
				break;
			case 2:
				newStep = Math.max(0, step - 1);
				break;
			case 3:
			case 4:
				// A correct answer is the ordinary next rung, Hard included: a
				// ladder of minutes and hours has no "too early" to speak of,
				// and a Hard that held the step sent answered cards straight
				// back. Only Easy leaves the ladder.
				newStep = step + 1;
				break;
			case 5:
				// Far too early: off the ladder altogether.
				return this.graduate(now, EASY_GRADUATING_INTERVAL_MINUTES);
		}

		if (newStep > lastStep) {
			return this.graduate(now);
		}

		const interval = steps[newStep];
		return new SrsSchedule(
			this.easeFactor,
			interval,
			this.repetitions + 1,
			newStep,
			interval === 0 ? now : addMinutesToIso(now, interval),
			now,
			this.lapseCount,
			this.learningSteps,
			this.relearningSteps,
		);
	}

	private graduate(
		now: string,
		interval: number = GRADUATING_INTERVAL_MINUTES,
	): SrsSchedule {
		return new SrsSchedule(
			this.easeFactor,
			interval,
			this.repetitions + 1,
			null,
			addMinutesToIso(now, interval),
			now,
			this.lapseCount,
			this.learningSteps,
			this.relearningSteps,
		);
	}

	private handleGraduatedPhase(rating: RecallRating, now: string): SrsSchedule {
		let newEf = this.easeFactor;
		let newInterval: number;

		switch (rating.value) {
			case 1: {
				newEf = this.easeFactor.adjust(-0.3);
				newInterval = LAPSE_RECOVERY_INTERVAL_MINUTES;
				break;
			}
			case 2: {
				newEf = this.easeFactor.adjust(-0.3);
				newInterval = LAPSE_RECOVERY_INTERVAL_MINUTES;
				break;
			}
			case 3: {
				newInterval = Math.round(this.interval * this.easeFactor.value);
				break;
			}
			case 4: {
				newEf = this.easeFactor.adjust(0.1);
				newInterval = Math.round(
					this.interval * this.easeFactor.value * GOOD_GROWTH,
				);
				break;
			}
			case 5: {
				newEf = this.easeFactor.adjust(0.2);
				newInterval = Math.round(
					this.interval * this.easeFactor.value * EASY_GROWTH,
				);
				break;
			}
		}

		newInterval = Math.min(newInterval, MAX_INTERVAL_MINUTES);
		const newLapseCount = rating.isLapse
			? this.lapseCount + 1
			: this.lapseCount;

		return new SrsSchedule(
			newEf,
			newInterval,
			this.repetitions + 1,
			null,
			addMinutesToIso(now, newInterval),
			now,
			newLapseCount,
			this.learningSteps,
			this.relearningSteps,
		);
	}
}
