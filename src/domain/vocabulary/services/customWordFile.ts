import type { CustomWord } from "../../shared/types";

/** What a learner types or imports for one word; the rest is filled in. */
export interface CustomWordInput {
	thai: string;
	english: string;
	romanization?: string;
	wordClass?: string;
	/** Blank or absent means "as soon as the letters are taught". */
	rank?: number | null;
}

export interface WordProblem {
	/** 1-based line in the imported text; 0 when not from a file. */
	line: number;
	message: string;
}

/** The classes the dictionary uses, by their stored code. */
export const WORD_CLASSES: readonly { code: string; label: string }[] = [
	{ code: "n", label: "Noun" },
	{ code: "v", label: "Verb" },
	{ code: "adj", label: "Adjective" },
	{ code: "adv", label: "Adverb" },
	{ code: "pron", label: "Pronoun" },
	{ code: "prep", label: "Preposition" },
	{ code: "conj", label: "Conjunction" },
	{ code: "part", label: "Particle" },
	{ code: "det", label: "Determiner" },
	{ code: "clf", label: "Classifier" },
	{ code: "aux", label: "Auxiliary" },
];

/** A code or a full name ("noun") to the code; "" when it is neither. */
export function normaliseWordClass(value: string | undefined): string {
	const v = (value ?? "").trim().toLowerCase();
	return (
		WORD_CLASSES.find((c) => c.code === v || c.label.toLowerCase() === v)
			?.code ?? ""
	);
}

const MAX_THAI = 60;
const MAX_TEXT = 120;
const THAI_LETTER = /[ก-๛]/;

/**
 * Why this word cannot be added, or null. The colon matters: a card id is
 * `vocab:<thai>:<property>` and is split on it.
 */
export function wordProblem(input: CustomWordInput): string | null {
	const thai = input.thai.trim();
	if (!thai) return "The Thai word is empty.";
	if (!THAI_LETTER.test(thai)) return `"${thai}" has no Thai letters.`;
	if (thai.includes(":")) return `"${thai}" contains a colon.`;
	if (thai.length > MAX_THAI) return `"${thai}" is too long.`;
	if (!input.english.trim()) return `"${thai}" has no meaning.`;
	if (input.english.length > MAX_TEXT) return `"${thai}": meaning too long.`;
	if ((input.romanization ?? "").length > MAX_TEXT) {
		return `"${thai}": romanization too long.`;
	}
	if (input.wordClass?.trim() && !normaliseWordClass(input.wordClass)) {
		return `"${thai}": unknown word class "${input.wordClass.trim()}".`;
	}
	const rank = input.rank;
	if (rank != null && (!Number.isInteger(rank) || rank < 0)) {
		return `"${thai}": rank must be a whole number, 0 or more.`;
	}
	return null;
}

/** What the bulk import expects, for the learner to fill in. */
export const CUSTOM_WORDS_TEMPLATE = `\uFEFFthai,english,romanization,class,rank
ใบสั่งซื้อ,purchase order,bai sàng súue,n,400
`;

/** Splits delimited text into rows, honouring "quoted, fields" and "" escapes. */
function splitRows(text: string, delimiter: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i] as string;
		if (quoted) {
			if (ch === '"' && text[i + 1] === '"') {
				field += '"';
				i++;
			} else if (ch === '"') quoted = false;
			else field += ch;
		} else if (ch === '"' && field === "") quoted = true;
		else if (ch === delimiter) {
			row.push(field);
			field = "";
		} else if (ch === "\n" || ch === "\r") {
			if (ch === "\r" && text[i + 1] === "\n") i++;
			row.push(field);
			field = "";
			rows.push(row);
			row = [];
		} else field += ch;
	}
	row.push(field);
	rows.push(row);
	return rows;
}

const COLUMN_NAMES: Record<string, keyof CustomWordInput> = {
	thai: "thai",
	word: "thai",
	english: "english",
	meaning: "english",
	translation: "english",
	romanization: "romanization",
	pronunciation: "romanization",
	roman: "romanization",
	class: "wordClass",
	wordclass: "wordClass",
	word_class: "wordClass",
	type: "wordClass",
	rank: "rank",
	priority: "rank",
	frequency: "rank",
};
const POSITIONAL: (keyof CustomWordInput)[] = [
	"thai",
	"english",
	"romanization",
	"wordClass",
	"rank",
];

/**
 * Words from pasted or uploaded text: this app's own JSON export, or
 * comma-, semicolon- or tab-separated rows. A header row, if present, names
 * the columns; without one they are Thai, English, romanization, class, rank.
 */
export function parseCustomWords(raw: string): {
	words: CustomWordInput[];
	problems: WordProblem[];
} {
	const text = raw.replace(/^﻿/, "").trim();
	const words: CustomWordInput[] = [];
	const problems: WordProblem[] = [];
	if (!text) return { words, problems };

	const take = (input: CustomWordInput, line: number) => {
		const problem = wordProblem(input);
		if (problem) problems.push({ line, message: problem });
		else words.push(input);
	};

	if (text.startsWith("{")) {
		try {
			const list = (JSON.parse(text) as { words?: unknown }).words;
			if (!Array.isArray(list)) throw new Error("no words");
			list.forEach((item, i) => {
				const w = (item ?? {}) as Record<string, unknown>;
				take(
					{
						thai: typeof w.thai === "string" ? w.thai : "",
						english: typeof w.english === "string" ? w.english : "",
						romanization:
							typeof w.romanization === "string" ? w.romanization : "",
						wordClass: typeof w.wordClass === "string" ? w.wordClass : "",
						rank: typeof w.rank === "number" ? w.rank : null,
					},
					i + 1,
				);
			});
		} catch {
			problems.push({ line: 0, message: "This is not a custom words file." });
		}
		return { words, problems };
	}

	const firstLine = text.split(/\r?\n/, 1)[0] as string;
	const delimiter = firstLine.includes("\t")
		? "\t"
		: firstLine.includes(",")
			? ","
			: firstLine.includes(";")
				? ";"
				: ",";
	const rows = splitRows(text, delimiter);

	let columns = POSITIONAL;
	let start = 0;
	const header = (rows[0] ?? []).map((c) => c.trim().toLowerCase());
	const named = header.map((c) => COLUMN_NAMES[c]);
	if (named.includes("thai") && named.includes("english")) {
		columns = named as (keyof CustomWordInput)[];
		start = 1;
	}

	for (let i = start; i < rows.length; i++) {
		const cells = rows[i] as string[];
		if (cells.every((c) => c.trim() === "")) continue;
		const input: Record<string, string> = {};
		columns.forEach((name, col) => {
			if (name) input[name] = (cells[col] ?? "").trim();
		});
		const rankText = input.rank ?? "";
		take(
			{
				thai: input.thai ?? "",
				english: input.english ?? "",
				romanization: input.romanization ?? "",
				wordClass: input.wordClass ?? "",
				rank: rankText === "" ? null : Number(rankText),
			},
			i + 1,
		);
	}
	return { words, problems };
}

function csvCell(value: string): string {
	return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Spreadsheet-friendly; the byte-order mark makes Excel read Thai correctly. */
export function customWordsToCsv(words: readonly CustomWord[]): string {
	const lines = words.map((w) =>
		[w.thai, w.english, w.romanization, w.wordClass, w.rank ?? ""]
			.map((v) => csvCell(String(v)))
			.join(","),
	);
	return `﻿${["thai,english,romanization,class,rank", ...lines].join("\n")}\n`;
}
