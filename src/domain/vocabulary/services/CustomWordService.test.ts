import { describe, expect, it } from "vitest";
import { InMemoryStorage } from "../../../infrastructure/persistence/Storage";
import { StorageCardRepository } from "../../../infrastructure/persistence/StorageCardRepository";
import { StorageLearnerStateRepository } from "../../../infrastructure/persistence/StorageLearnerStateRepository";
import { consonants, lessons } from "../../script/data/symbols";
import { RecallRating } from "../../srs/value-objects/RecallRating";
import type { VocabEntry } from "../types";
import { CustomWordService } from "./CustomWordService";
import { customWordsToCsv, parseCustomWords } from "./customWordFile";
import { VocabularyService } from "./VocabularyLessonService";

function base(thai: string, rank: number, chars: string[]): VocabEntry {
	return {
		thai,
		romanization: "x",
		word_class: "noun",
		english: `meaning of ${thai}`,
		rank,
		frequency: 1,
		mnemonic: null,
		characters: chars,
		syllables: [],
		toneRules: [],
		toneStatus: "unsegmented",
		specialRules: [],
		thai_audio_file: null,
		english_audio_file: null,
		image_file: null,
		samples: [],
		source: "test",
	};
}

function setup() {
	const storage = new InMemoryStorage();
	const cards = new StorageCardRepository(storage);
	const state = new StorageLearnerStateRepository(storage);
	const vocabulary = [base("มา", 1, ["ม", "า"]), base("ไป", 2, ["ไ", "ป"])];
	const words = new CustomWordService(state, cards, vocabulary);
	const vocab = new VocabularyService(cards, state, vocabulary);
	return { words, vocab, vocabulary, state, cards, storage };
}

describe("CustomWordService", () => {
	it("adds a word to the shared dictionary", () => {
		const { words, vocabulary } = setup();

		expect(words.add({ thai: "ใบสั่งซื้อ", english: "purchase order" })).toBeNull();

		const entry = vocabulary.find((e) => e.thai === "ใบสั่งซื้อ");
		expect(entry?.source).toBe("custom");
		expect(entry?.rank).toBe(0);
	});

	it("rejects bad words and ones the dictionary already has", () => {
		const { words } = setup();

		expect(words.add({ thai: "abc", english: "x" })).toMatch(/no Thai letters/);
		expect(words.add({ thai: "ก:ข", english: "x" })).toMatch(/colon/);
		expect(words.add({ thai: "กข", english: " " })).toMatch(/no meaning/);
		expect(words.add({ thai: "มา", english: "x" })).toMatch(
			/already in the dictionary/,
		);
		expect(words.add({ thai: "กข", english: "x", rank: -1 })).toMatch(/rank/);
	});

	it("comes back after a reload", () => {
		const { words, state, cards } = setup();
		words.add({ thai: "กข", english: "x", rank: 5 });

		const vocabulary = [base("มา", 1, ["ม"])];
		new CustomWordService(state, cards, vocabulary).load();

		expect(vocabulary.map((e) => e.thai)).toEqual(["มา", "กข"]);
		expect(vocabulary[1]?.rank).toBe(5);
	});

	it("is introduced once its letters are taught, and by rank", () => {
		const { words, vocab, state } = setup();
		words.add({ thai: "กา", english: "crow", rank: 0 });
		// Nothing taught yet: it cannot be read, so it is not offered.
		expect(vocab.getUnlearnedWords().map((e) => e.thai)).not.toContain("กา");

		const first = lessons.find((l) => l.number === 1);
		expect(first).toBeDefined();
		const needed = [...new Set([...consonants.map((c) => c.character)])];
		expect(needed).toContain("ก");
		// Complete every lesson so all letters are taught.
		for (let n = 1; n <= 40; n++) state.addCompletedLesson(n);
		const offered = vocab.getUnlearnedWords().map((e) => e.thai);
		expect(offered).toContain("กา");
	});

	it("does not hold the rank window while it waits", () => {
		const { words, vocab, state } = setup();
		words.add({ thai: "กา", english: "crow", rank: 0 });
		for (let n = 1; n <= 40; n++) state.addCompletedLesson(n);

		// A custom word that is never learned must not stop rank 1 and 2 words
		// from being the window's anchor.
		const offered = vocab.getUnlearnedWords().map((e) => e.thai);
		expect(offered).toEqual(expect.arrayContaining(["มา", "ไป"]));
	});

	it("keeps review progress when the meaning is edited", () => {
		const { words, vocab, cards } = setup();
		words.add({ thai: "กา", english: "crow" });
		vocab.addWord("กา");
		const before = cards.findById("vocab:กา:thaiToEnglish", "vocab");
		before?.recordReview(RecallRating.GOOD, new Date().toISOString());
		if (before) cards.save(before);

		expect(words.update("กา", { thai: "กา", english: "raven" })).toBeNull();

		const t2e = cards.findById("vocab:กา:thaiToEnglish", "vocab");
		expect(t2e?.correctAnswer).toBe("raven");
		expect(t2e?.schedule.toDTO().repetitions).toBe(
			before?.schedule.toDTO().repetitions,
		);
		expect(
			cards.findById("vocab:กา:englishToThai", "vocab")?.question,
		).toContain("raven");
	});

	it("deletes the word and its cards", () => {
		const { words, vocab, vocabulary, cards } = setup();
		words.add({ thai: "กา", english: "crow" });
		vocab.addWord("กา");

		words.remove("กา");

		expect(vocabulary.some((e) => e.thai === "กา")).toBe(false);
		expect(cards.findAll("vocab")).toHaveLength(0);
		expect(words.count()).toBe(0);
	});

	it("imports new and existing words and reports the skipped ones", () => {
		const { words } = setup();
		words.add({ thai: "กา", english: "crow" });

		const { words: rows, problems } = parseCustomWords(
			"thai,english,romanization,class,rank\nกา,raven,gaa,noun,\nขา,leg,khǎa,,30\nhello,x\n",
		);
		const result = words.importWords(rows, problems);

		expect(result.added).toBe(1);
		expect(result.updated).toBe(1);
		expect(result.skipped).toHaveLength(1);
		expect(words.list().find((w) => w.thai === "ขา")?.rank).toBe(30);
	});

	it("round-trips through CSV and JSON", () => {
		const { words } = setup();
		words.add({
			thai: "กา",
			english: 'a "crow", black',
			romanization: "gaa",
			rank: 7,
		});

		for (const text of [words.exportCsv(), words.exportJson()]) {
			const { words: rows, problems } = parseCustomWords(text);
			expect(problems).toEqual([]);
			expect(rows).toEqual([
				{
					thai: "กา",
					english: 'a "crow", black',
					romanization: "gaa",
					wordClass: "",
					rank: 7,
				},
			]);
		}
	});
});

describe("parseCustomWords", () => {
	it("reads headerless tab-separated rows", () => {
		const { words } = parseCustomWords("กา\tcrow\tgaa\n");
		expect(words[0]).toMatchObject({
			thai: "กา",
			english: "crow",
			romanization: "gaa",
		});
	});

	it("maps columns by header name in any order", () => {
		const { words } = parseCustomWords("Meaning;Word;Priority\ncrow;กา;12");
		expect(words[0]).toMatchObject({ thai: "กา", english: "crow", rank: 12 });
	});

	it("flags a non-numeric rank and a broken file", () => {
		expect(parseCustomWords("กา,crow,,,abc").problems).toHaveLength(1);
		expect(parseCustomWords("{not json").problems[0]?.message).toMatch(
			/not a custom words file/,
		);
	});

	it("writes an empty list as just a header", () => {
		expect(customWordsToCsv([])).toBe("﻿thai,english,romanization,class,rank\n");
	});
});
