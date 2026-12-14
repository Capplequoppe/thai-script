/** Consonant classes, lowest first. */
export const CLASS_ORDER = ["low", "mid", "high"] as const;

/** Tones as they sit in the voice: low, rising, mid, falling, high. */
export const TONE_ORDER = ["low", "rising", "mid", "falling", "high"] as const;

/**
 * Answer choices in their natural order when they are all classes or all
 * tones; any other set is left as given. Classes are checked first: "low",
 * "mid" and "high" read the same in both lists, and the class order is the
 * one a learner expects for a set made only of those.
 */
export function orderChoices(choices: readonly string[]): string[] {
	for (const order of [
		CLASS_ORDER,
		TONE_ORDER,
	] as readonly (readonly string[])[]) {
		if (choices.every((c) => order.includes(c))) {
			return [...choices].sort((a, b) => order.indexOf(a) - order.indexOf(b));
		}
	}
	return [...choices];
}
