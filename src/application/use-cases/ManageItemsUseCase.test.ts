import { beforeEach, describe, expect, it, vi } from "vitest";
import { GrammarReviewCard } from "../../domain/grammar/entities/GrammarReviewCard";
import type { CardRepository } from "../../domain/ports/CardRepository";
import { ScriptPropertyCard } from "../../domain/script/entities/ScriptPropertyCard";
import { SrsSchedule } from "../../domain/srs/value-objects/SrsSchedule";
import { SrsStage } from "../../domain/srs/value-objects/SrsStage";
import { VocabCard } from "../../domain/vocabulary/entities/VocabCard";
import { ManageItemsUseCase } from "./ManageItemsUseCase";

function makeScriptCard(id: string): ScriptPropertyCard {
	return new ScriptPropertyCard(
		id,
		"What is this?",
		"ก",
		["ก", "ข", "ค", "ง"],
		SrsSchedule.initial(),
		"ก",
		"recognition",
		1,
	);
}

function makeGrammarCard(id: string): GrammarReviewCard {
	return new GrammarReviewCard(
		id,
		"Which particle marks the subject?",
		"ว่า",
		["ว่า", "ที่", "ซึ่ง", "อัน"],
		SrsSchedule.initial(),
		"grammar-topic-1",
		"subjectMarker",
	);
}

function makeVocabCard(id: string): VocabCard {
	return new VocabCard(
		id,
		"What does this mean?",
		"come",
		["come", "go", "eat", "drink"],
		SrsSchedule.initial(),
		"มา",
		"thaiToEnglish",
	);
}

function createMockCardRepo(): {
	[K in keyof CardRepository]: ReturnType<typeof vi.fn>;
} {
	return {
		findById: vi.fn().mockReturnValue(null),
		findDue: vi.fn().mockReturnValue([]),
		findAll: vi.fn().mockReturnValue([]),
		save: vi.fn(),
		saveAll: vi.fn(),
		remove: vi.fn(),
	};
}

describe("ManageItemsUseCase", () => {
	let useCase: ManageItemsUseCase;
	let mockCardRepo: ReturnType<typeof createMockCardRepo>;

	beforeEach(() => {
		mockCardRepo = createMockCardRepo();
		useCase = new ManageItemsUseCase(mockCardRepo as unknown as CardRepository);
	});

	describe("overrideCardStage", () => {
		it("loads the card, applies the stage override, and saves it", () => {
			const card = makeScriptCard("script-1");
			mockCardRepo.findById.mockReturnValue(card);

			useCase.overrideCardStage("script-1", "script", SrsStage.GURU);

			expect(mockCardRepo.findById).toHaveBeenCalledWith("script-1", "script");
			expect(mockCardRepo.save).toHaveBeenCalledTimes(1);

			const savedCard = mockCardRepo.save.mock
				.calls[0][0] as ScriptPropertyCard;
			expect(savedCard.stage).toBe(SrsStage.GURU);
		});

		it("is a no-op when the card id is not found", () => {
			mockCardRepo.findById.mockReturnValue(null);

			useCase.overrideCardStage("unknown-id", "script", SrsStage.MASTER);

			expect(mockCardRepo.save).not.toHaveBeenCalled();
		});

		it("works for the grammar pool", () => {
			const card = makeGrammarCard("grammar-1");
			mockCardRepo.findById.mockReturnValue(card);

			useCase.overrideCardStage("grammar-1", "grammar", SrsStage.ENLIGHTENED);

			expect(mockCardRepo.findById).toHaveBeenCalledWith(
				"grammar-1",
				"grammar",
			);
			expect(mockCardRepo.save).toHaveBeenCalledTimes(1);

			const savedCard = mockCardRepo.save.mock.calls[0][0] as GrammarReviewCard;
			expect(savedCard.stage).toBe(SrsStage.ENLIGHTENED);
		});

		it("works for the vocab pool", () => {
			const card = makeVocabCard("vocab-1");
			mockCardRepo.findById.mockReturnValue(card);

			useCase.overrideCardStage("vocab-1", "vocab", SrsStage.BURNED);

			expect(mockCardRepo.findById).toHaveBeenCalledWith("vocab-1", "vocab");
			expect(mockCardRepo.save).toHaveBeenCalledTimes(1);

			const savedCard = mockCardRepo.save.mock.calls[0][0] as VocabCard;
			expect(savedCard.stage).toBe(SrsStage.BURNED);
		});
	});

	describe("overrideCardsStage", () => {
		it("moves every named card in one save and leaves the rest alone", () => {
			const a = makeScriptCard("a");
			const b = makeScriptCard("b");
			const other = makeScriptCard("other");
			const v = makeVocabCard("v");
			mockCardRepo.findAll.mockImplementation((pool: string) =>
				pool === "script" ? [a, b, other] : pool === "vocab" ? [v] : [],
			);

			useCase.overrideCardsStage(
				[
					{ id: "a", pool: "script" },
					{ id: "b", pool: "script" },
					{ id: "v", pool: "vocab" },
					{ id: "missing", pool: "script" },
				],
				SrsStage.BURNED,
			);

			expect(mockCardRepo.save).not.toHaveBeenCalled();
			expect(mockCardRepo.saveAll).toHaveBeenCalledTimes(1);
			const saved = mockCardRepo.saveAll.mock.calls[0][0] as { id: string }[];
			expect(saved.map((c) => c.id).sort()).toEqual(["a", "b", "v"]);
			expect(a.stage).toBe(SrsStage.BURNED);
			expect(v.stage).toBe(SrsStage.BURNED);
			expect(other.stage).not.toBe(SrsStage.BURNED);
		});
	});
});
