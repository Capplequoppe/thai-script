import { describe, expect, it } from "vitest";
import { RecallRating } from "../../srs/value-objects/RecallRating";
import { SentenceReviewCard } from "../entities/SentenceReviewCard";
import type { SentenceEntry } from "../types";
import { generateSentenceCards } from "./SentenceCardGenerator";

function makeSentenceEntry(overrides?: Partial<SentenceEntry>): SentenceEntry {
	return {
		id: "greet-001",
		thai: "มา กิน กัน",
		romanization: "maa kin kan",
		english: "Come eat together",
		words: ["มา", "กิน", "กัน"],
		difficulty: 1,
		thai_audio_file: null,
		cards: {
			readingComprehension: {
				distractors: [
					"Come sleep together",
					"Go eat alone",
					"Come drink together",
				],
			},
		},
		...overrides,
	};
}

function makeSentenceEntryWithAudio(
	overrides?: Partial<SentenceEntry>,
): SentenceEntry {
	return makeSentenceEntry({
		thai_audio_file: "/audio/greet-001.mp3",
		cards: {
			readingComprehension: {
				distractors: [
					"Come sleep together",
					"Go eat alone",
					"Come drink together",
				],
			},
			listeningComprehension: {
				distractors: [
					"Come sleep together",
					"Go eat alone",
					"Come drink together",
				],
			},
			sentenceBuilding: {
				characterDistractors: ["ไ", "ป", "ห", "ร", "อ"],
			},
		},
		...overrides,
	});
}

describe("generateSentenceCards", () => {
	it("generates reading comprehension + sentence spelling for entry without audio", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		expect(cards).toHaveLength(2);
		expect(cards.map((c) => c.property).sort()).toEqual(
			["readingComprehension", "sentenceBuilding"].sort(),
		);
	});

	it("generates 4 cards for entry with audio and all card types", () => {
		const cards = generateSentenceCards(makeSentenceEntryWithAudio());
		expect(cards).toHaveLength(4);
	});

	it("generates reading comprehension card with correct ID format", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		const rc = cards.find((c) => c.property === "readingComprehension");
		expect(rc).toBeDefined();
		expect(rc!.id).toBe("sentence:greet-001:readingComprehension");
		expect(rc!.sentenceId).toBe("greet-001");
		expect(rc!.question).toBe("มา กิน กัน");
		expect(rc!.correctAnswer).toBe("Come eat together");
	});

	it("reading comprehension card has 4 choices including correct answer", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		const rc = cards.find((c) => c.property === "readingComprehension")!;
		expect(rc.choices).toHaveLength(4);
		expect(rc.choices).toContain("Come eat together");
	});

	it("listening comprehension card has audio URL", () => {
		const cards = generateSentenceCards(makeSentenceEntryWithAudio());
		const lc = cards.find((c) => c.property === "listeningComprehension");
		expect(lc).toBeDefined();
		expect(lc!.audioUrl).toBe("/audio/greet-001.mp3");
		expect(lc!.choices).toHaveLength(4);
		expect(lc!.choices).toContain("Come eat together");
	});

	it("sentence spelling card tiles are the sentence's own distinct characters, no distractors", () => {
		const cards = generateSentenceCards(makeSentenceEntryWithAudio());
		const sb = cards.find((c) => c.property === "sentenceBuilding");
		expect(sb).toBeDefined();
		expect(sb!.correctAnswer).toBe("มา กิน กัน");
		expect(sb!.question).toBe("Come eat together");
		expect(sb!.audioUrl).toBe("/audio/greet-001.mp3");
		// One tile per distinct character, in alphabet order: a letter used
		// twice is tapped twice, so the tiles do not give away how often.
		expect(sb!.choices).toEqual([..."กนมัาิ"]);
	});

	it("sentence spelling card is generated even without audio or distractor data", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		const sb = cards.find((c) => c.property === "sentenceBuilding");
		expect(sb).toBeDefined();
		expect(sb!.correctAnswer).toBe("มา กิน กัน");
		expect(sb!.question).toBe("Come eat together");
		expect(sb!.audioUrl).toBeUndefined();
		// One tile per distinct character, in alphabet order: a letter used
		// twice is tapped twice, so the tiles do not give away how often.
		expect(sb!.choices).toEqual([..."กนมัาิ"]);
	});

	it("self-validation card is flashcard style with no choices", () => {
		const cards = generateSentenceCards(makeSentenceEntryWithAudio());
		const sv = cards.find((c) => c.property === "selfValidation");
		expect(sv).toBeDefined();
		expect(sv!.question).toBe("Come eat together");
		expect(sv!.correctAnswer).toBe("มา กิน กัน");
		expect(sv!.choices).toHaveLength(0);
		expect(sv!.audioUrl).toBe("/audio/greet-001.mp3");
	});

	it("cards have initialized SRS data on the 2-step sentence learning ladder", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		for (const card of cards) {
			expect(card.srs.easeFactor).toBe(2.5);
			expect(card.srs.learningStep).toBe(0);
			expect(card.srs.interval).toBe(0);
			expect(card.srs.lapseCount).toBe(0);
		}
	});

	it("a generated card graduates after exactly 2 correct answers", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		const dto = cards[0]!;
		const now = "2026-01-01T00:00:00.000Z";

		const card = SentenceReviewCard.fromDTO({ ...dto, srs: dto.srs });
		card.recordReview(RecallRating.GOOD, now);
		expect(card.schedule.learningStep).toBe(1);

		card.recordReview(RecallRating.GOOD, now);
		expect(card.schedule.learningStep).toBeNull();
		expect(card.schedule.interval).toBe(2880);
	});

	it("does not generate audio-dependent cards when no audio", () => {
		const cards = generateSentenceCards(makeSentenceEntry());
		expect(
			cards.find((c) => c.property === "listeningComprehension"),
		).toBeUndefined();
		expect(cards.find((c) => c.property === "selfValidation")).toBeUndefined();
		// Spelling is not audio-dependent — it's still generated.
		expect(cards.find((c) => c.property === "sentenceBuilding")).toBeDefined();
	});
});
