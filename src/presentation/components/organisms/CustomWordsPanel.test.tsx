// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithApp } from "../../test-utils/renderWithApp";
import { CustomWordsPanel } from "./CustomWordsPanel";

function type(label: string, value: string) {
	fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("CustomWordsPanel", () => {
	it("adds a word by hand and keeps it", () => {
		const app = renderWithApp(<CustomWordsPanel />);
		type("Thai", "ใบสั่งซื้อ");
		type("Meaning", "purchase order");
		type("Introduce at rank (optional)", "400");
		fireEvent.click(screen.getByRole("button", { name: "Add word" }));

		expect(app.app.value.customWords.list()[0]).toMatchObject({
			thai: "ใบสั่งซื้อ",
			rank: 400,
		});
	});

	it("explains why a word was refused", () => {
		renderWithApp(<CustomWordsPanel />);
		type("Thai", "hello");
		type("Meaning", "x");
		fireEvent.click(screen.getByRole("button", { name: "Add word" }));

		expect(screen.getByRole("alert").textContent).toMatch(/no Thai letters/);
	});

	it("previews and imports a chosen file", async () => {
		const app = renderWithApp(<CustomWordsPanel />);
		const file = new File(
			[
				"ใบสั่งซื้อ,purchase order,,n\nงบดุล,balance sheet,,noun,5\nbad,row\nกขค,x,,wizard",
			],
			"words.csv",
		);
		fireEvent.change(screen.getByLabelText("Choose a file of words"), {
			target: { files: [file] },
		});

		expect(
			await screen.findByText(/2 ready to import, 2 with a problem/),
		).toBeTruthy();
		expect(screen.getByText(/unknown word class "wizard"/)).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Import 2 words" }));

		expect(app.app.value.customWords.count()).toBe(2);
		expect(
			app.app.value.customWords.list().find((w) => w.thai === "งบดุล")
				?.wordClass,
		).toBe("n");
	});

	it("offers word classes as a list, not free text", () => {
		renderWithApp(<CustomWordsPanel />);

		expect(screen.getByLabelText("Word class (optional)").tagName).toBe(
			"SELECT",
		);
		expect(screen.queryByLabelText("Words to import")).toBeNull();
	});
});
