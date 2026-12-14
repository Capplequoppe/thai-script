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

	it("previews and imports pasted rows", () => {
		const app = renderWithApp(<CustomWordsPanel />);
		fireEvent.change(screen.getByLabelText("Words to import"), {
			target: { value: "ใบสั่งซื้อ,purchase order\nงบดุล,balance sheet\nbad,row" },
		});

		expect(
			screen.getByText(/2 ready to import, 1 with a problem/),
		).toBeTruthy();
		fireEvent.click(screen.getByRole("button", { name: "Import 2 words" }));

		expect(app.app.value.customWords.count()).toBe(2);
		expect(screen.getByText(/Added 2, updated 0, skipped 1/)).toBeTruthy();
	});
});
