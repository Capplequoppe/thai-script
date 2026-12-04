// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { lessonSequence } from "../../domain/script/data/lessonSequence";
import { generateCardsForLesson } from "../../domain/script/services/ScriptCardGenerator";
import { renderWithApp, stubDeckJson } from "../test-utils/renderWithApp";
import { LessonPage } from "./LessonPage";

const cardless = lessonSequence.filter(
	(entry) => generateCardsForLesson(entry.position).length === 0,
);

describe("LessonPage — a lesson with nothing to quiz still completes", () => {
	it("covers the opening lesson, the one a reset learner meets first", () => {
		expect(cardless.map((entry) => entry.id)).toContain("lesson-loops");
	});

	it.each(cardless)("marks $id complete when its deck ends", async (entry) => {
		stubDeckJson(`/thai-script/lessons/${entry.id}/deck.json`, {
			lessonId: entry.id,
			title: "Stub",
			slides: [
				{ kind: "retrieval", id: "try", prompt: "Q?", revealSlideId: "show" },
				{ kind: "reveal", id: "show", retrievalSlideId: "try", answers: ["a"] },
			],
		});
		const storageSeed = lessonSequence
			.filter((e) => e.position < entry.position)
			.map((e) => e.position);
		const view = renderWithApp(
			<Routes>
				<Route path="/lesson/:lessonNumber" element={<LessonPage />} />
			</Routes>,
			{},
			{ route: `/lesson/${entry.position}` },
		);
		for (const position of storageSeed)
			view.app.value.lesson.completeScript(position);

		await screen.findByText("Q?");
		fireEvent.keyDown(window, { key: "ArrowRight" });
		// Out of the deck, then through whatever rule cards the lesson has —
		// three of these four show some before handing over.
		for (let step = 0; step < 12; step++) {
			const button = screen.queryByRole("button", {
				name: /next|continue|finish/i,
			});
			if (!button) break;
			fireEvent.click(button);
		}

		expect(view.app.value.lesson.getCompletedScriptLessons()).toContain(
			entry.position,
		);
		expect(view.app.value.lesson.getNextScript()).toBe(entry.position + 1);
	});
});
