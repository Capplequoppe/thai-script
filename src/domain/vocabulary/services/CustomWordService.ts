import type { CardRepository } from "../../ports/CardRepository";
import type { LearnerStateRepository } from "../../ports/LearnerStateRepository";
import { consonants, toneMarks, vowels } from "../../script/data/symbols";
import type { CustomWord } from "../../shared/types";
import { VocabCard } from "../entities/VocabCard";
import type { VocabEntry } from "../types";
import {
	type CustomWordInput,
	customWordsToCsv,
	normaliseWordClass,
	type WordProblem,
	wordProblem,
} from "./customWordFile";

/** The letters a lesson teaches; anything else in a word never blocks it. */
const TAUGHT_LETTERS: ReadonlySet<string> = new Set([
	...consonants.map((c) => c.character),
	...toneMarks.map((t) => t.character),
	...vowels.flatMap((v) =>
		[...v.character].filter((ch) => "฀" <= ch && ch <= "๿"),
	),
]);

/** The dictionary entry for a custom word, shaped like the built-in ones. */
export function customWordEntry(word: CustomWord): VocabEntry {
	return {
		thai: word.thai,
		romanization: word.romanization,
		// Words saved while the class was free text may hold "noun" and the like.
		word_class: normaliseWordClass(word.wordClass),
		english: word.english,
		// Rank 0 is "as soon as it can be read": always inside the window.
		rank: word.rank ?? 0,
		frequency: 0,
		mnemonic: null,
		characters: [
			...new Set([...word.thai].filter((c) => TAUGHT_LETTERS.has(c))),
		],
		syllables: [],
		toneRules: [],
		// Without a syllable breakdown no tone is asked for.
		toneStatus: "unsegmented",
		specialRules: [],
		thai_audio_file: null,
		english_audio_file: null,
		image_file: null,
		samples: [],
		source: "custom",
	};
}

export interface ImportResult {
	added: number;
	updated: number;
	skipped: WordProblem[];
}

/**
 * The learner's own words. They live in the same array as the built-in
 * dictionary, so every service that reads vocabulary sees them, and from
 * there they are introduced, scheduled and reviewed like any other word.
 */
export class CustomWordService {
	private readonly builtIn: ReadonlySet<string>;

	/** `vocabulary` is shared and edited in place. */
	constructor(
		private readonly stateRepo: LearnerStateRepository,
		private readonly cardRepo: CardRepository,
		private readonly vocabulary: VocabEntry[],
	) {
		this.builtIn = new Set(
			vocabulary.filter((e) => e.source !== "custom").map((e) => e.thai),
		);
	}

	/** Puts the stored words into the shared dictionary; run at start-up. */
	load(): void {
		for (const word of Object.values(this.stateRepo.getCustomWords())) {
			this.place(word);
		}
	}

	list(): CustomWord[] {
		return Object.values(this.stateRepo.getCustomWords()).sort((a, b) =>
			b.updatedAt.localeCompare(a.updatedAt),
		);
	}

	count(): number {
		return Object.keys(this.stateRepo.getCustomWords()).length;
	}

	/** Adds a word, or reports why not. */
	add(
		input: CustomWordInput,
		now: string = new Date().toISOString(),
	): string | null {
		const problem = this.check(input);
		if (problem) return problem;
		if (this.stateRepo.getCustomWords()[input.thai.trim()]) {
			return `"${input.thai.trim()}" is already in your list.`;
		}
		this.save(input, now);
		return null;
	}

	/** Changes a word; review progress is kept and its cards say the new text. */
	update(
		thai: string,
		input: CustomWordInput,
		now: string = new Date().toISOString(),
	): string | null {
		const before = this.stateRepo.getCustomWords()[thai];
		if (!before) return "That word is not in your list.";
		if (input.thai.trim() !== thai) return "The Thai spelling cannot change.";
		const problem = wordProblem(input);
		if (problem) return problem;
		this.save(input, now);
		this.refreshCards(
			before,
			this.stateRepo.getCustomWords()[thai] as CustomWord,
		);
		return null;
	}

	/** Takes the word out, with any review progress it had. */
	remove(thai: string): void {
		if (!this.stateRepo.getCustomWords()[thai]) return;
		for (const card of this.cardRepo.findAll("vocab")) {
			if (card.id.split(":")[1] === thai)
				this.cardRepo.remove(card.id, "vocab");
		}
		this.stateRepo.removeMyWord(thai);
		this.stateRepo.setCustomWord(thai, null);
		const at = this.vocabulary.findIndex(
			(e) => e.thai === thai && e.source === "custom",
		);
		if (at >= 0) this.vocabulary.splice(at, 1);
	}

	/** Adds new words and updates ones already in the list. */
	importWords(
		words: readonly CustomWordInput[],
		problems: readonly WordProblem[] = [],
		now: string = new Date().toISOString(),
	): ImportResult {
		const result: ImportResult = {
			added: 0,
			updated: 0,
			skipped: [...problems],
		};
		const seen = new Set<string>();
		words.forEach((input, i) => {
			const thai = input.thai.trim();
			const problem =
				this.check(input) ??
				(seen.has(thai) ? `"${thai}" appears twice.` : null);
			if (problem) {
				result.skipped.push({ line: i + 1, message: problem });
				return;
			}
			seen.add(thai);
			if (this.stateRepo.getCustomWords()[thai]) {
				this.update(thai, { ...input, thai }, now);
				result.updated++;
			} else {
				this.save(input, now);
				result.added++;
			}
		});
		return result;
	}

	exportJson(now: Date = new Date()): string {
		return JSON.stringify(
			{
				format: "thai-srs-custom-words",
				version: 1,
				exportedAt: now.toISOString(),
				words: this.list().map(({ updatedAt: _omit, ...word }) => word),
			},
			null,
			2,
		);
	}

	exportCsv(): string {
		return customWordsToCsv(this.list());
	}

	private check(input: CustomWordInput): string | null {
		const problem = wordProblem(input);
		if (problem) return problem;
		const thai = input.thai.trim();
		return this.builtIn.has(thai)
			? `"${thai}" is already in the dictionary.`
			: null;
	}

	private save(input: CustomWordInput, now: string): void {
		const word: CustomWord = {
			thai: input.thai.trim(),
			english: input.english.trim(),
			romanization: (input.romanization ?? "").trim(),
			wordClass: normaliseWordClass(input.wordClass),
			rank: input.rank ?? null,
			updatedAt: now,
		};
		this.stateRepo.setCustomWord(word.thai, word);
		this.place(word);
	}

	private place(word: CustomWord): void {
		const entry = customWordEntry(word);
		const at = this.vocabulary.findIndex(
			(e) => e.thai === word.thai && e.source === "custom",
		);
		if (at >= 0) this.vocabulary[at] = entry;
		else if (!this.builtIn.has(word.thai)) this.vocabulary.push(entry);
	}

	/** Cards hold the meaning as text, so an edit has to reach them too. */
	private refreshCards(before: CustomWord, after: CustomWord): void {
		if (before.english === after.english) return;
		for (const card of this.cardRepo.findAll("vocab")) {
			if (card.id.split(":")[1] !== after.thai) continue;
			const dto = (card as VocabCard).toDTO();
			let next = dto;
			if (dto.property === "thaiToEnglish") {
				next = {
					...dto,
					correctAnswer: after.english,
					choices: dto.choices.map((c) =>
						c === before.english ? after.english : c,
					),
				};
			} else if (dto.property === "englishToThai") {
				next = {
					...dto,
					promptWord: after.english,
					question: `Which Thai word means "${after.english}"?`,
				};
			} else if (dto.property === "spelling") {
				next = {
					...dto,
					question: `Spell the Thai word for "${after.english}"`,
				};
			} else continue;
			this.cardRepo.save(VocabCard.fromDTO(next));
		}
	}
}
