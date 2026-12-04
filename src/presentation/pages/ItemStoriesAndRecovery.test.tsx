// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { lessons } from "../../domain/script/data/symbols";
import { VIDEO_LIBRARY } from "../../domain/script/data/videoLibrary";
import { InMemoryStorage } from "../../infrastructure/persistence/Storage";
import { renderWithApp, StubAudio } from "../test-utils/renderWithApp";
import { LearnedItemsPage } from "./LearnedItemsPage";
import { RecoveryPage } from "./RecoveryPage";

function learned(positions: number[]) {
	const state = new InMemoryStorage().load();
	state.completedLessons.push(...positions);
	return state;
}

describe("Items — a symbol's mnemonic story", () => {
	it("can be read and listened to from the consonant's card", () => {
		renderWithApp(<LearnedItemsPage />, { state: learned([1, 2]) });
		fireEvent.click(screen.getByText("ม"));

		expect(screen.getByText(/^The horse\. Low class/)).toBeTruthy();
		expect(screen.queryByText(/\[pause\]/)).toBeNull();
		fireEvent.click(
			screen.getByRole("button", { name: /Listen to the story/ }),
		);
		expect(StubAudio.createdUrls.length).toBeGreaterThan(0);
	});

	it("offers a vowel its story from the lesson", () => {
		renderWithApp(<LearnedItemsPage />, { state: learned([1, 2]) });
		fireEvent.click(screen.getByRole("button", { name: /^Vowels/ }));
		fireEvent.click(screen.getByText("sara aa"));
		expect(
			screen.getByRole("button", { name: /Read and hear its story/ }),
		).toBeTruthy();
	});
});

describe("RecoveryPage", () => {
	it("spreads a backlog and can take it back", () => {
		// Seeded cards are overdue by construction of `DEFAULT_SRS`.
		const view = renderWithApp(<RecoveryPage />, {}, { symbols: ["ก", "ข"] });
		const dueNow = view.app.value.recovery.countOverdue();
		expect(dueNow).toBe(2);

		fireEvent.click(
			screen.getByRole("button", { name: "Start comeback plan" }),
		);
		expect(screen.getByRole("status").textContent).toMatch(/2 reviews spread/);

		fireEvent.click(screen.getByRole("button", { name: "Undo plan" }));
		expect(screen.getByRole("status").textContent).toMatch(/2 cards put back/);
	});
});

describe("video library", () => {
	it("lists every video a current lesson points at", () => {
		const urls = new Set(VIDEO_LIBRARY.map((v) => v.url));
		for (const lesson of lessons) {
			if (lesson.videoUrl) expect(urls).toContain(lesson.videoUrl);
		}
		expect(VIDEO_LIBRARY).toHaveLength(25);
	});
});
