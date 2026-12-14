/**
 * The order character tiles are laid out in: the Thai alphabet's own, so a
 * letter is always in the same place. Consonants come first, then the vowels
 * (the ones written before a consonant last) and the tone marks, because that
 * is how Unicode lays out the Thai block. Anything else follows, as given.
 */
export function orderThaiTiles(tiles: readonly string[]): string[] {
	const rank = (tile: string): number => {
		const code = tile.codePointAt(0) ?? 0;
		return code >= 0x0e01 && code <= 0x0e5b ? code : Number.MAX_SAFE_INTEGER;
	};
	return tiles
		.map((tile, index) => ({ tile, index }))
		.sort((a, b) => rank(a.tile) - rank(b.tile) || a.index - b.index)
		.map(({ tile }) => tile);
}
