// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { SrsStage } from "../../domain/srs/value-objects/SrsStage";
import { VocabCard } from "../../domain/vocabulary/entities/VocabCard";
import { AppContext } from "../context/AppContext";
import { snapshotState } from "../context/snapshotState";
import { makeAppValue } from "../test-utils/renderWithApp";
import { StageItemsPage } from "./StageItemsPage";

afterEach(cleanup);

function card(property: string, promptWord: string) {
	return VocabCard.fromDTO({
		id: `vocab:มา:${property}`,
		question: "?",
		correctAnswer: "x",
		choices: ["x", "y"],
		promptWord,
		property,
		srs: {
			easeFactor: 2.5,
			interval: 2880,
			repetitions: 4,
			learningStep: null,
			nextReviewDate: "2020-01-01T00:00:00.000Z",
			lastReviewDate: null,
			lapseCount: 0,
		},
	});
}

function openItem() {
	const app = makeAppValue({
		extraCards: [card("thaiToEnglish", "มา"), card("englishToThai", "to come")],
	});
	render(
		<AppContext.Provider value={{ ...app.value, state: app.storage.load() }}>
			<MemoryRouter initialEntries={["/progress/Guru"]}>
				<Routes>
					<Route path="/progress/:stage" element={<StageItemsPage />} />
				</Routes>
			</MemoryRouter>
		</AppContext.Provider>,
	);
	return app;
}

describe("overriding an item", () => {
	it("lists a word once, whatever each of its cards shows as the prompt", () => {
		openItem();

		expect(screen.getByText("1 item")).toBeTruthy();
	});

	it("moves every card of the item to the chosen time", () => {
		const app = openItem();
		fireEvent.click(screen.getByText("มา"));
		fireEvent.click(screen.getByRole("button", { name: "Override Stage" }));
		const before = Date.now();
		fireEvent.click(
			screen.getByRole("button", { name: "Next review: 3 hours" }),
		);

		for (const c of app.cardRepo.findAll("vocab")) {
			const wait = new Date(c.schedule.nextReviewDate).getTime() - before;
			expect(wait).toBeGreaterThanOrEqual(180 * 60_000);
			expect(wait).toBeLessThan(181 * 60_000);
		}
	});

	it("brings a burned card back when it is given a time", () => {
		const app = openItem();
		const id = "vocab:มา:thaiToEnglish";
		app.value.items.overrideCardStage(id, "vocab", SrsStage.BURNED);
		app.value.items.scheduleCard(id, "vocab", 0);

		const c = app.cardRepo.findById(id, "vocab");
		expect(c?.schedule.stage.name).toBe("Enlightened");
		expect(c?.isDue(new Date().toISOString())).toBe(true);
	});

	it("ends the item's drill when it is burned", () => {
		const app = openItem();
		app.value.drill.flag("vocab:มา");
		fireEvent.click(screen.getByText("มา"));
		fireEvent.click(screen.getByRole("button", { name: "Override Stage" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Set stage to Burned" }),
		);

		expect(app.value.drill.getDueCount()).toBe(0);
	});

	it("shows the new stage on the open item at once", () => {
		const app = makeAppValue({ extraCards: [card("thaiToEnglish", "มา")] });
		function Live() {
			const [state, setState] = useState(() =>
				snapshotState(app.storage.load()),
			);
			const refresh = () => setState(snapshotState(app.storage.load()));
			return (
				<AppContext.Provider value={{ ...app.value, state, refresh }}>
					<MemoryRouter initialEntries={["/progress/Guru"]}>
						<Routes>
							<Route path="/progress/:stage" element={<StageItemsPage />} />
						</Routes>
					</MemoryRouter>
				</AppContext.Provider>
			);
		}
		render(<Live />);
		fireEvent.click(screen.getByText("มา"));
		fireEvent.click(screen.getByRole("button", { name: "Override Stage" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Set stage to Master" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Close" }));

		expect(screen.getByText("Master")).toBeTruthy();
	});

	it("leaves nothing due after setting the item to Burned", () => {
		const app = openItem();
		fireEvent.click(screen.getByText("มา"));
		fireEvent.click(screen.getByRole("button", { name: "Override Stage" }));
		fireEvent.click(
			screen.getByRole("button", { name: "Set stage to Burned" }),
		);

		expect(app.value.review.getDueCount("vocab")).toBe(0);
	});
});
