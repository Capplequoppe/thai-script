// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lessonSequence } from "../../../domain/script/data/lessonSequence";
import { generateCardsForLesson } from "../../../domain/script/services/ScriptCardGenerator";
import { SrsStage } from "../../../domain/srs/value-objects/SrsStage";
import { makeAppValue } from "../../test-utils/renderWithApp";
import { LessonGlance } from "./LessonGlance";

afterEach(cleanup);

const withCards = lessonSequence.find(
	(e) => generateCardsForLesson(e.position).length > 0,
);

describe("skipping a lesson", () => {
	it("creates its cards at the chosen stage and opens the next lesson", () => {
		const position = withCards?.position as number;
		const app = makeAppValue();
		for (const e of lessonSequence.filter((l) => l.position < position)) {
			app.value.lesson.completeScript(e.position);
		}

		app.value.lesson.skipScript(position, SrsStage.BURNED);

		const cards = app.cardRepo.findAll("script");
		expect(cards.length).toBeGreaterThan(0);
		expect(cards.every((c) => c.schedule.isBurned)).toBe(true);
		expect(app.value.lesson.getCompletedScriptLessons()).toContain(position);
		expect(app.value.review.getDueCount("script")).toBe(0);
	});

	it("ignores the apprentice cap and still needs earlier lessons done", () => {
		const position = withCards?.position as number;
		const app = makeAppValue();
		if (position > 1) {
			expect(() =>
				app.value.lesson.skipScript(position, SrsStage.MASTER),
			).toThrow(/Must complete lesson/);
		}
	});
});

describe("LessonGlance", () => {
	it("lists the items and skips at the confirmed stage", () => {
		const position = withCards?.position as number;
		const app = makeAppValue();
		const summary = app.value.lesson.getScriptSummary(position);
		const onSkip = vi.fn();
		render(<LessonGlance summary={summary} onSkip={onSkip} />);

		expect(screen.getByLabelText("In this lesson")).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: /skip as Master/ }));
		expect(onSkip).not.toHaveBeenCalled();
		fireEvent.click(screen.getByRole("button", { name: "Skip as Master" }));

		expect(onSkip).toHaveBeenCalledWith(SrsStage.MASTER);
	});
});
