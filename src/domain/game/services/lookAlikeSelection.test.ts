import { describe, expect, it } from "vitest";
import type { LookAlikeWord } from "./lookAlike";
import { lookAlikeDistance, soundKey } from "./lookAlike";
import { selectLookAlikeRound } from "./lookAlikeSelection";

const word = (
	thaiWord: string,
	romanization: string,
	englishMeaning: string,
	audioUrl?: string,
): LookAlikeWord => ({
	thaiWord,
	romanization,
	englishMeaning,
	audioUrl,
	key: soundKey(romanization),
});

const ENTER = word("เข้า", "khâo", "enter");
const RICE = word("ข้าว", "khàao", "rice");
const INCREASE = word("ขึ้น", "khûen", "increase");
const YOU = word("คุณ", "khun", "you");
const PERSON = word("คน", "khon", "person");
const REACH = word("ถึง", "thǔeng", "reach");
const WATER = word("น้ำ", "náam", "water");

describe("soundKey / lookAlikeDistance", () => {
	it("drops tone marks but keeps vowel length", () => {
		expect(soundKey("khâo")).toBe("khao");
		expect(soundKey("khàao")).toBe("khaao");
	});

	it("treats the learner's example sets as look-alikes", () => {
		const d = (a: LookAlikeWord, b: LookAlikeWord) =>
			lookAlikeDistance(a.key, b.key);
		expect(d(ENTER, RICE)).not.toBeNull();
		expect(d(INCREASE, YOU)).not.toBeNull();
		expect(d(YOU, PERSON)).not.toBeNull();
		expect(d(INCREASE, REACH)).not.toBeNull();
		expect(d(ENTER, WATER)).toBeNull();
	});
});

describe("selectLookAlikeRound", () => {
	const words = [ENTER, RICE, INCREASE, YOU, PERSON, REACH, WATER];

	it("asks each word with look-alikes at most once, never the loner", () => {
		const round = selectLookAlikeRound(words, 99);
		const asked = round.map((item) => item.thaiWord);
		expect(new Set(asked).size).toBe(asked.length);
		expect(asked).not.toContain("น้ำ");
		expect(asked.sort()).toEqual(["เข้า", "ข้าว", "ขึ้น", "คุณ", "คน", "ถึง"].sort());
	});

	it("puts the target among distinct look-alikes, never padding with strangers", () => {
		for (const item of selectLookAlikeRound(words, 99)) {
			const thai = item.options.map((o) => o.thaiWord);
			expect(thai).toContain(item.thaiWord);
			expect(new Set(thai).size).toBe(thai.length);
			expect(thai).not.toContain("น้ำ");
			expect(item.options.length).toBeGreaterThanOrEqual(2);
			expect(item.options.length).toBeLessThanOrEqual(4);
			const meanings = item.options.map((o) => o.englishMeaning);
			expect(new Set(meanings).size).toBe(meanings.length);
		}
	});

	it("only asks by sound when the word has a recording", () => {
		const recorded = [{ ...ENTER, audioUrl: "enter.mp3" }, { ...RICE }];
		const directions = new Set<string>();
		for (let i = 0; i < 40; i++) {
			for (const item of selectLookAlikeRound(recorded, 9)) {
				if (item.thaiWord === "ข้าว") {
					expect(item.challengeDirection).toBe("meaningToThai");
				}
				directions.add(`${item.thaiWord}:${item.challengeDirection}`);
			}
		}
		expect(directions).toContain("เข้า:audioToThai");
		expect(directions).toContain("เข้า:meaningToThai");
	});

	it("gives nothing when there are no look-alikes, or the same meaning", () => {
		expect(selectLookAlikeRound([ENTER, WATER], 5)).toEqual([]);
		expect(
			selectLookAlikeRound([ENTER, word("เข้า2", "khao", "enter")], 5),
		).toEqual([]);
	});

	it("only asks for matching when there are three or more options", () => {
		const seen = new Set<string>();
		for (let i = 0; i < 40; i++) {
			for (const item of selectLookAlikeRound(words, 99)) {
				if (item.challengeDirection === "matchMeanings") {
					expect(item.options.length).toBeGreaterThanOrEqual(3);
				}
				seen.add(item.challengeDirection);
			}
		}
		expect(seen).toContain("matchMeanings");
		for (let i = 0; i < 20; i++) {
			for (const item of selectLookAlikeRound([ENTER, RICE], 9)) {
				expect(item.challengeDirection).not.toBe("matchMeanings");
			}
		}
	});

	it("honours the requested count", () => {
		expect(selectLookAlikeRound(words, 2)).toHaveLength(2);
	});
});
