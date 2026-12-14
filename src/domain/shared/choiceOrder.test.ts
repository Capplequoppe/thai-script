import { describe, expect, it } from "vitest";
import { orderChoices } from "./choiceOrder";

describe("orderChoices", () => {
	it("puts classes low, mid, high", () => {
		expect(orderChoices(["mid", "high", "low"])).toEqual([
			"low",
			"mid",
			"high",
		]);
	});

	it("puts tones low, rising, mid, falling, high", () => {
		expect(orderChoices(["high", "mid", "rising", "low", "falling"])).toEqual([
			"low",
			"rising",
			"mid",
			"falling",
			"high",
		]);
	});

	it("orders a partial set of tones, and leaves other answers alone", () => {
		expect(orderChoices(["falling", "mid", "rising", "high"])).toEqual([
			"rising",
			"mid",
			"falling",
			"high",
		]);
		expect(orderChoices(["ก", "mid", "ข"])).toEqual(["ก", "mid", "ข"]);
	});
});
