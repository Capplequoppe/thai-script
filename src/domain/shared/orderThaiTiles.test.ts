import { describe, expect, it } from "vitest";
import { orderThaiTiles } from "./orderThaiTiles";

describe("orderThaiTiles", () => {
	it("lays letters out in alphabet order, whatever order they come in", () => {
		const a = orderThaiTiles(["ม", "า", "ก", "่", "ข"]);
		const b = orderThaiTiles(["ข", "่", "า", "ม", "ก"]);

		expect(a).toEqual(["ก", "ข", "ม", "า", "่"]);
		expect(b).toEqual(a);
	});

	it("puts the vowels written before the consonant after the others", () => {
		expect(orderThaiTiles(["เ", "ก", "ะ", "ี"])).toEqual(["ก", "ะ", "ี", "เ"]);
	});

	it("keeps repeats together and leaves other characters last, in order", () => {
		expect(orderThaiTiles(["ก", "b", "ก", "a", "ข"])).toEqual([
			"ก",
			"ก",
			"ข",
			"b",
			"a",
		]);
	});
});
