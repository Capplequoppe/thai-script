// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { Flashcard } from "../components/organisms/Flashcard";
import { AppContext } from "../context/AppContext";
import { makeAppValue, renderWithApp } from "../test-utils/renderWithApp";
import { DictionaryPage } from "./DictionaryPage";
import { DrillPage } from "./DrillPage";

afterEach(cleanup);

describe("study tools", () => {
	it("lets a learner with nothing unlocked add a word from the dictionary", () => {
		const { app } = renderWithApp(<DictionaryPage />);

		fireEvent.change(screen.getByLabelText("Search dictionary"), {
			target: { value: "air conditioner" },
		});
		fireEvent.click(screen.getAllByText("air conditioner")[0] as HTMLElement);
		fireEvent.click(screen.getByRole("button", { name: "Add to my words" }));

		expect(app.value.vocab.getMyWords()).toHaveLength(1);
	});

	it("removes an added word, and its drill, after confirming", () => {
		const app = makeAppValue();
		app.value.lesson.addVocabWord("แอร์");
		app.value.drill.flag("vocab:แอร์");
		render(
			<AppContext.Provider value={{ ...app.value, state: app.storage.load() }}>
				<MemoryRouter>
					<DictionaryPage />
				</MemoryRouter>
			</AppContext.Provider>,
		);

		fireEvent.click(screen.getByText("แอร์"));
		fireEvent.click(
			screen.getByRole("button", { name: "Remove from my words" }),
		);
		fireEvent.click(screen.getByRole("button", { name: "Remove" }));

		expect(app.cardRepo.findAll("vocab")).toEqual([]);
		expect(app.value.drill.isDrilled("vocab:แอร์")).toBe(false);
	});

	it("writes a mnemonic without the typing answering the card", () => {
		let rated = 0;
		const { app } = renderWithApp(
			<Flashcard
				card={{
					id: "vocab:มา:thaiToEnglish",
					question: "What does this word mean?",
					correctAnswer: "to come",
					choices: [],
				}}
				onRate={() => rated++}
			/>,
		);
		fireEvent.click(screen.getByRole("button", { name: /Show Answer/ }));
		fireEvent.click(screen.getByRole("button", { name: "Add my mnemonic" }));
		const box = screen.getByRole("textbox", { name: "My mnemonic" });
		fireEvent.keyDown(box, { key: "3" });
		fireEvent.change(box, { target: { value: "a horse comes" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));

		expect(rated).toBe(0);
		expect(app.value.mnemonics.get("vocab:มา")).toBe("a horse comes");
		expect(screen.getByText(/a horse comes/)).toBeTruthy();
	});

	it("flags a learned item and starts a drill session", () => {
		const { app } = renderWithApp(
			<DrillPage />,
			{},
			{ graduatedVocab: ["มา"] },
		);

		fireEvent.click(screen.getByRole("button", { name: /มา/ }));
		fireEvent.click(screen.getByRole("button", { name: "Drill this item" }));
		expect(app.value.drill.isDrilled("vocab:มา")).toBe(true);

		// The harness's refresh is inert; typing re-renders the page.
		fireEvent.change(screen.getByLabelText("Search learned items"), {
			target: { value: "x" },
		});
		fireEvent.click(
			screen.getByRole("button", { name: "Start drill (1 due)" }),
		);
		expect(screen.getByText("Drill Session")).toBeTruthy();
	});
});
