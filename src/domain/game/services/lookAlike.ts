import type { LookAlikeOption } from "../types";

/**
 * The romanization with its tone marks removed and nothing else touched, so
 * `khâo` and `khàao` become `khao` and `khaao`: the way a word sounds to a
 * learner who cannot yet hear the tone, which is exactly the learner this
 * mode is for. Vowel length is kept — `khao` against `khaao` is a real,
 * audible difference and one of the pairs worth practising.
 */
export function soundKey(romanization: string): string {
	return romanization
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z]/g, "");
}

/** Plain Levenshtein distance; the strings are a handful of letters. */
export function editDistance(a: string, b: string): number {
	if (a === b) return 0;
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const current = [i];
		for (let j = 1; j <= b.length; j++) {
			current[j] = Math.min(
				(previous[j] as number) + 1,
				(current[j - 1] as number) + 1,
				(previous[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
			);
		}
		previous = current;
	}
	return previous[b.length] as number;
}

/**
 * How far apart two sound keys may be and still count as look-alikes: one
 * letter, or two once both words are long enough (five letters or more)
 * that two letters is still a small share of them. `khuen` and `thueng`
 * are two letters apart and a classic mix-up; `ka` and `ma` are one letter
 * apart and are a different mix-up, handled by the one-letter rule.
 */
export function lookAlikeDistance(a: string, b: string): number | null {
	if (a.length === 0 || b.length === 0) return null;
	const limit = Math.min(a.length, b.length) >= 5 ? 2 : 1;
	if (Math.abs(a.length - b.length) > limit) return null;
	const distance = editDistance(a, b);
	return distance <= limit ? distance : null;
}

/** A learned word, as the look-alike selection sees it. */
export interface LookAlikeWord extends LookAlikeOption {
	readonly key: string;
}
