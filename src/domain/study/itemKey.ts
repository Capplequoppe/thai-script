import type { CardPool } from "../shared/CardPool";

/**
 * One learning item — a symbol, tone rule, word, grammar point or sentence —
 * written `<pool>:<item>`. Derived from a card id, so every surface that holds
 * a card can name the item it belongs to without knowing the card's type.
 */
export function itemKeyOfCardId(cardId: string): string {
	const [head, second] = cardId.split(":");
	if (head === "vocab" || head === "grammar" || head === "sentence") {
		return `${head}:${second}`;
	}
	// Tone rules are one card each, and their id is the item.
	if (head === "tone-rule" || head === "tone-mark-rule") {
		return `script:${cardId}`;
	}
	return `script:${cardId.slice(0, cardId.lastIndexOf(":"))}`;
}

export function poolOfItemKey(key: string): CardPool {
	return key.slice(0, key.indexOf(":")) as CardPool;
}

export function itemOfKey(key: string): string {
	return key.slice(key.indexOf(":") + 1);
}
