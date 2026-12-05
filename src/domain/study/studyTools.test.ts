import { beforeEach, describe, expect, it } from "vitest";
import { InMemoryStorage } from "../../infrastructure/persistence/Storage";
import {
	getDrillDict,
	StorageCardRepository,
} from "../../infrastructure/persistence/StorageCardRepository";
import { StorageLearnerStateRepository } from "../../infrastructure/persistence/StorageLearnerStateRepository";
import { VocabCard } from "../vocabulary/entities/VocabCard";
import { CustomMnemonicService } from "./CustomMnemonicService";
import { DrillService } from "./DrillService";
import { itemKeyOfCardId } from "./itemKey";

const NOW = "2026-12-05T10:00:00.000Z";
const LATER = "2027-03-01T10:00:00.000Z";

function card(id: string) {
	return VocabCard.fromDTO({
		id,
		question: "?",
		correctAnswer: "to come",
		choices: ["to come", "to go"],
		promptWord: "มา",
		property: "thaiToEnglish",
		srs: {
			easeFactor: 2.1,
			interval: 40000,
			repetitions: 9,
			learningStep: null,
			nextReviewDate: LATER,
			lastReviewDate: NOW,
			lapseCount: 3,
		},
	});
}

let storage: InMemoryStorage;
let cards: StorageCardRepository;
let drills: DrillService;
let mnemonics: CustomMnemonicService;

beforeEach(() => {
	storage = new InMemoryStorage();
	cards = new StorageCardRepository(storage);
	const stateRepo = new StorageLearnerStateRepository(storage);
	drills = new DrillService(
		cards,
		new StorageCardRepository(storage, getDrillDict),
		stateRepo,
	);
	mnemonics = new CustomMnemonicService(stateRepo);
	cards.saveAll([card("vocab:มา:thaiToEnglish")]);
});

describe("itemKeyOfCardId", () => {
	it.each([
		["vocab:มา:spelling", "vocab:มา"],
		["grammar:svo:recognition", "grammar:svo"],
		["sentence:basic-001:sentenceBuilding", "sentence:basic-001"],
		["ก:audioRecognition", "script:ก"],
		["tone-rule:low-live", "script:tone-rule:low-live"],
		["tone-mark-rule:mai ek-low", "script:tone-mark-rule:mai ek-low"],
	])("reads %s as %s", (id, key) => {
		expect(itemKeyOfCardId(id)).toBe(key);
	});
});

describe("DrillService", () => {
	const normal = () => cards.findAll("vocab")[0]?.schedule.toDTO();

	it("starts a flagged item from zero, due at once", () => {
		expect(drills.flag("vocab:มา", NOW)).toBe(true);

		const drilled = drills.getDrilledItems()[0]?.cards[0]?.schedule;
		expect(drilled?.repetitions).toBe(0);
		expect(drilled?.lapseCount).toBe(0);
		expect(drilled?.isInLearning).toBe(true);
		expect(drills.getDueCount(NOW)).toBe(1);
	});

	it("never moves the normal schedule", () => {
		const before = normal();
		drills.flag("vocab:มา", NOW);
		drills.recordReview("vocab:มา:thaiToEnglish", 1, NOW);
		drills.unflag("vocab:มา");

		expect(normal()).toEqual(before);
	});

	it("forgets drill progress when unflagged, but not when flagged twice", () => {
		const reps = () =>
			drills.getDrilledItems()[0]?.cards[0]?.schedule.repetitions;
		drills.flag("vocab:มา", NOW);
		drills.recordReview("vocab:มา:thaiToEnglish", 3, NOW);
		drills.flag("vocab:มา", NOW);
		expect(reps()).toBeGreaterThan(0);

		drills.unflag("vocab:มา");
		expect(drills.isDrilled("vocab:มา")).toBe(false);
		drills.flag("vocab:มา", NOW);
		expect(reps()).toBe(0);
	});

	it("cannot drill something never learned", () => {
		expect(drills.flag("vocab:ไป", NOW)).toBe(false);
	});

	it("survives an export and import", () => {
		drills.flag("vocab:มา", NOW);
		mnemonics.set("vocab:มา", "a horse comes", NOW);
		const other = new InMemoryStorage();
		other.importData(storage.exportData());

		expect(Object.keys(other.load().drills?.vocab ?? {})).toEqual([
			"vocab:มา:thaiToEnglish",
		]);
		expect(other.load().customMnemonics?.["vocab:มา"]?.text).toBe(
			"a horse comes",
		);
	});
});

describe("CustomMnemonicService", () => {
	it("saves, replaces and removes by blank text", () => {
		mnemonics.set("vocab:มา", "  first ", NOW);
		expect(mnemonics.get("vocab:มา")).toBe("first");
		mnemonics.set("vocab:มา", "second", NOW);
		expect(mnemonics.get("vocab:มา")).toBe("second");
		mnemonics.set("vocab:มา", "   ", NOW);
		expect(mnemonics.count()).toBe(0);
	});

	it("keeps the later edit when two devices are merged", () => {
		mnemonics.set("vocab:มา", "newer", LATER);
		const old = new InMemoryStorage();
		new CustomMnemonicService(new StorageLearnerStateRepository(old)).set(
			"vocab:มา",
			"older",
			NOW,
		);
		storage.importData(old.exportData());

		expect(mnemonics.get("vocab:มา")).toBe("newer");
	});

	it("exports a file keyed by item", () => {
		mnemonics.set("script:ก", "a chicken", NOW);

		expect(JSON.parse(mnemonics.exportJson(NOW)).mnemonics).toEqual([
			{
				key: "script:ก",
				pool: "script",
				item: "ก",
				text: "a chicken",
				updatedAt: NOW,
			},
		]);
	});
});
