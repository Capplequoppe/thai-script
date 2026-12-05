// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UnlockSuggestion } from "../../../domain/sentence/services/SentenceLessonService";
import type { SentenceEntry } from "../../../domain/sentence/types";
import { SentenceUnlockSuggestions } from "./SentenceUnlockSuggestions";

afterEach(cleanup);

function makeSentence(overrides: Partial<SentenceEntry> = {}): SentenceEntry {
	return {
		id: "s1",
		thai: "มา กิน",
		romanization: "maa gin",
		english: "Come eat",
		words: ["มา", "กิน"],
		difficulty: 1,
		thai_audio_file: null,
		cards: { readingComprehension: { distractors: [] } },
		...overrides,
	};
}

describe("SentenceUnlockSuggestions", () => {
	it("renders nothing when there are no suggestions", () => {
		const { container } = render(
			<SentenceUnlockSuggestions suggestions={[]} onAddWord={() => {}} />,
		);
		expect(container.firstChild).toBeNull();
	});

	it("says a sentence with no other missing words needs only this one", () => {
		render(
			<SentenceUnlockSuggestions
				suggestions={[{ sentence: makeSentence(), missingWords: [] }]}
				onAddWord={() => {}}
			/>,
		);

		expect(screen.getByText("Unlocks once you add this word")).toBeTruthy();
	});

	it("shows a chip per missing word and adds it when clicked", () => {
		const onAddWord = vi.fn();
		render(
			<SentenceUnlockSuggestions
				suggestions={[{ sentence: makeSentence(), missingWords: ["กิน"] }]}
				onAddWord={onAddWord}
			/>,
		);

		fireEvent.click(screen.getByText("กิน"));

		expect(onAddWord).toHaveBeenCalledWith("กิน");
	});
});
