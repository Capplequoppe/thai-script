import { describe, expect, it } from "vitest";
import {
	InMemoryJsonStore,
	type JsonStore,
} from "../../infrastructure/persistence/JsonStore";
import { InMemoryStorage } from "../../infrastructure/persistence/Storage";
import { StorageCardRepository } from "../../infrastructure/persistence/StorageCardRepository";
import { ScriptPropertyCard } from "../script/entities/ScriptPropertyCard";
import { RecallRating } from "../srs/value-objects/RecallRating";
import { type SrsDataDTO, SrsSchedule } from "../srs/value-objects/SrsSchedule";
import { VocabCard } from "../vocabulary/entities/VocabCard";
import { RecoveryService, type RecoverySnapshot } from "./RecoveryService";

const NOW = "2026-12-04T12:00:00.000Z";
const DAY = 86_400_000;
const later = (days: number) =>
	new Date(Date.parse(NOW) + days * DAY).toISOString();

const srs = (over: Partial<SrsDataDTO> = {}): SrsDataDTO => ({
	easeFactor: 2.5,
	interval: 60_480,
	repetitions: 5,
	learningStep: null,
	nextReviewDate: "2026-10-01T00:00:00.000Z",
	lastReviewDate: "2026-09-01T00:00:00.000Z",
	lapseCount: 1,
	...over,
});

const script = (id: string, lesson: number, data = srs()) =>
	new ScriptPropertyCard(
		id,
		"q",
		"a",
		["a"],
		SrsSchedule.fromDTO(data),
		id,
		"recognition",
		lesson,
	);

const vocab = (thai: string, data = srs()) =>
	VocabCard.fromDTO({
		id: `vocab:${thai}:thaiToEnglish`,
		question: "q",
		correctAnswer: "a",
		choices: ["a"],
		srs: data,
		promptWord: thai,
		property: "thaiToEnglish",
	} as Parameters<typeof VocabCard.fromDTO>[0]);

function setup(
	store: JsonStore<RecoverySnapshot | null> = new InMemoryJsonStore(),
) {
	const cards = new StorageCardRepository(new InMemoryStorage());
	cards.saveAll([
		vocab("ข"),
		vocab("ก"),
		script("late", 9),
		script("early", 2),
		script("future", 1, srs({ nextReviewDate: later(10) })),
	]);
	const ranks = new Map([
		["vocab:ก:thaiToEnglish", 1],
		["vocab:ข:thaiToEnglish", 2],
	]);
	const service = new RecoveryService(
		cards,
		store,
		(card) => ranks.get(card.id) ?? 0,
	);
	return { cards, service };
}

const due = (cards: StorageCardRepository, id: string) =>
	(cards.findById(id, "script") ?? cards.findById(id, "vocab"))?.schedule;

describe("RecoveryService", () => {
	it("deals the overdue backlog into daily doses, script first and in course order", () => {
		const { cards, service } = setup();
		expect(service.countOverdue(NOW)).toBe(4);

		service.apply({ perDay: 2, soften: true }, NOW);

		expect(due(cards, "early")?.nextReviewDate).toBe(NOW);
		expect(due(cards, "late")?.nextReviewDate).toBe(NOW);
		expect(due(cards, "vocab:ก:thaiToEnglish")?.nextReviewDate).toBe(later(1));
		expect(due(cards, "vocab:ข:thaiToEnglish")?.nextReviewDate).toBe(later(1));
		expect(due(cards, "future")?.nextReviewDate).toBe(later(10));
		expect(service.countOverdue(NOW)).toBe(2);
	});

	it("softens a long interval without erasing the card's history", () => {
		const { cards, service } = setup();
		service.apply({ perDay: 50, soften: true }, NOW);
		const schedule = due(cards, "early");
		expect(schedule?.stage.name).toBe("Guru");
		expect(schedule?.interval).toBe(2880);
		expect(schedule?.repetitions).toBe(5);
		expect(schedule?.toDTO().lapseCount).toBe(1);
	});

	it("keeps stages when asked to only spread", () => {
		const { cards, service } = setup();
		service.apply({ perDay: 50, soften: false }, NOW);
		expect(due(cards, "early")?.interval).toBe(60_480);
	});

	it("never promotes a card that is still being learned", () => {
		const { cards, service } = setup();
		cards.save(script("new", 3, srs({ learningStep: 1, interval: 10 })));
		service.apply({ perDay: 50, soften: true }, NOW);
		expect(due(cards, "new")?.learningStep).toBe(1);
		expect(due(cards, "new")?.interval).toBe(10);
	});

	it("reports what is still waiting", () => {
		const { service } = setup();
		service.apply({ perDay: 1, soften: true }, NOW);
		expect(service.status(NOW)).toEqual({ waiting: 3, lastDose: later(3) });
	});

	it("undoes the plan, but not for cards reviewed since", () => {
		const { cards, service } = setup();
		service.apply({ perDay: 50, soften: true }, NOW);
		const reviewed = cards.findById("early", "script");
		reviewed?.recordReview(RecallRating.fromRaw(4), later(0.1));
		if (reviewed) cards.save(reviewed);

		expect(service.undo()).toEqual({ restored: 3, kept: 1 });
		expect(due(cards, "late")?.toDTO()).toEqual(srs());
		expect(due(cards, "early")?.repetitions).toBe(6);
		expect(service.status(NOW)).toBeNull();
	});

	it("still undoes to the original schedule after planning twice", () => {
		const { cards, service } = setup();
		service.apply({ perDay: 1, soften: true }, NOW);
		service.apply({ perDay: 1, soften: true }, later(1));
		service.undo();
		for (const id of ["early", "late", "vocab:ก:thaiToEnglish"]) {
			expect(due(cards, id)?.toDTO()).toEqual(srs());
		}
	});

	it("changes nothing when the undo copy cannot be saved", () => {
		const { cards, service } = setup({
			load: () => ({ status: "empty" }),
			save: () => ({ status: "failed" }),
		});
		expect(() => service.apply({ perDay: 1, soften: true }, NOW)).toThrow();
		expect(due(cards, "late")?.toDTO()).toEqual(srs());
	});
});
