// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LookAlikeGameItem } from "../../../domain/game/types";
import { LookAlikeChallenge } from "./LookAlikeChallenge";

const item: LookAlikeGameItem = {
	kind: "lookAlike",
	challengeDirection: "meaningToThai",
	thaiWord: "ข้าว",
	romanization: "khàao",
	englishMeaning: "rice",
	options: [
		{ thaiWord: "เข้า", romanization: "khâo", englishMeaning: "enter" },
		{ thaiWord: "ข้าว", romanization: "khàao", englishMeaning: "rice" },
	],
};

describe("LookAlikeChallenge", () => {
	afterEach(cleanup);

	it("shows the look-alikes side by side without romanization", () => {
		render(<LookAlikeChallenge item={item} onRate={() => {}} />);
		expect(screen.getByText("rice")).toBeTruthy();
		expect(screen.getByText("เข้า")).toBeTruthy();
		expect(screen.getByText("ข้าว")).toBeTruthy();
		expect(screen.queryByText(/khâo/)).toBeNull();
	});

	it("rates a right answer Good and reveals every word", () => {
		const onRate = vi.fn();
		render(<LookAlikeChallenge item={item} onRate={onRate} />);
		fireEvent.click(screen.getByText("ข้าว"));
		expect(screen.getByText("Correct")).toBeTruthy();
		expect(screen.getByText(/khâo · enter/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Continue" }));
		expect(onRate).toHaveBeenCalledWith(4);
	});

	it("rates a wrong answer 2", () => {
		const onRate = vi.fn();
		render(<LookAlikeChallenge item={item} onRate={onRate} />);
		fireEvent.click(screen.getByText("เข้า"));
		expect(screen.getByText("Not quite")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Continue" }));
		expect(onRate).toHaveBeenCalledWith(2);
	});
});
