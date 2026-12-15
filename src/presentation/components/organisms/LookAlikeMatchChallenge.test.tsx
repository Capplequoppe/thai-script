// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LookAlikeGameItem } from "../../../domain/game/types";
import { LookAlikeMatchChallenge } from "./LookAlikeMatchChallenge";

const item: LookAlikeGameItem = {
	kind: "lookAlike",
	challengeDirection: "matchMeanings",
	thaiWord: "ข้าว",
	romanization: "khàao",
	englishMeaning: "rice",
	options: [
		{ thaiWord: "เข้า", romanization: "khâo", englishMeaning: "enter" },
		{ thaiWord: "ข้าว", romanization: "khàao", englishMeaning: "rice" },
		{ thaiWord: "เขา", romanization: "khǎo", englishMeaning: "he" },
	],
};

function matchAll(order: [string, string][]) {
	for (const [thai, meaning] of order) {
		fireEvent.click(screen.getByText(thai));
		fireEvent.click(screen.getByText(meaning));
	}
}

describe("LookAlikeMatchChallenge", () => {
	afterEach(cleanup);

	it("grades a clean match Good", () => {
		const onRate = vi.fn();
		render(<LookAlikeMatchChallenge item={item} onRate={onRate} />);
		expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
		matchAll([
			["เข้า", "enter"],
			["ข้าว", "rice"],
			["เขา", "he"],
		]);
		expect(screen.getByText("All matched")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Continue" }));
		expect(onRate).toHaveBeenCalledWith(4);
	});

	it("counts a wrong pairing and grades the round 2", () => {
		const onRate = vi.fn();
		render(<LookAlikeMatchChallenge item={item} onRate={onRate} />);
		fireEvent.click(screen.getByText("เข้า"));
		fireEvent.click(screen.getByText("rice"));
		matchAll([
			["เข้า", "enter"],
			["ข้าว", "rice"],
			["เขา", "he"],
		]);
		expect(screen.getByText(/1 mistake/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Continue" }));
		expect(onRate).toHaveBeenCalledWith(2);
	});

	it("hides the spellings when every word has a recording", () => {
		const audible: LookAlikeGameItem = {
			...item,
			options: item.options.map((o) => ({ ...o, audioUrl: "/a.mp3" })),
		};
		render(<LookAlikeMatchChallenge item={audible} onRate={() => {}} />);
		expect(screen.queryByText("เข้า")).toBeNull();
		expect(screen.getByText("Match each sound to its meaning")).toBeTruthy();
	});
});
