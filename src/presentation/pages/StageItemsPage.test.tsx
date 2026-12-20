// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { AppContextValue } from "../context/AppContext";
import {
	type MakeAppValueOptions,
	renderWithApp,
} from "../test-utils/renderWithApp";
import { StageItemsPage } from "./StageItemsPage";

function renderStagePage(
	stage: string,
	overrides: Partial<AppContextValue> = {},
	seed: MakeAppValueOptions = {},
) {
	return renderWithApp(
		<Routes>
			<Route path="/progress/:stage" element={<StageItemsPage />} />
		</Routes>,
		overrides,
		{ route: `/progress/${stage}`, ...seed },
	);
}

describe("StageItemsPage", () => {
	it("lists learned items whose combined stage matches the URL param", () => {
		renderStagePage("Apprentice", {}, { symbols: ["ม"] });

		expect(screen.getByText("Script (1)")).toBeTruthy();
		expect(screen.getByText("ม")).toBeTruthy();
	});

	it("shows an empty state when nothing is in the requested stage", () => {
		renderStagePage("Guru", {}, { symbols: ["ม"] });

		expect(
			screen.getByText("No items are currently in this stage."),
		).toBeTruthy();
		expect(screen.queryByText("ม")).toBeNull();
	});

	it("shows a fallback for an unrecognized stage", () => {
		renderStagePage("NotAStage", {}, { symbols: ["ม"] });

		expect(screen.getByText("Unknown stage")).toBeTruthy();
	});

	it("overrides every card of the selected item via the override sheet", () => {
		const overrideCardStage = vi.fn();
		const refresh = vi.fn();
		renderStagePage(
			"Apprentice",
			{
				items: { overrideCardStage } as unknown as AppContextValue["items"],
				refresh,
			},
			{ symbols: ["ม"] },
		);

		fireEvent.click(screen.getByText("ม"));
		fireEvent.click(screen.getByText("Override Stage"));
		fireEvent.click(screen.getByLabelText("Set stage to Burned"));

		expect(overrideCardStage).toHaveBeenCalledTimes(1);
		const [id, pool, stage] = overrideCardStage.mock.calls[0];
		expect(id).toBe("ม-recognition");
		expect(pool).toBe("script");
		expect(stage.name).toBe("Burned");
		expect(refresh).toHaveBeenCalled();
	});

	describe("bulk selection", () => {
		it("moves every selected item to the chosen stage after confirming", () => {
			const overrideCardsStage = vi.fn();
			const refresh = vi.fn();
			renderStagePage(
				"Apprentice",
				{
					items: {
						overrideCardsStage,
					} as unknown as AppContextValue["items"],
					refresh,
				},
				{ symbols: ["ม", "ก", "ข"] },
			);

			fireEvent.click(screen.getByLabelText("Select ม"));
			fireEvent.click(screen.getByLabelText("Select ก"));
			expect(screen.getByText("2 selected")).toBeTruthy();

			fireEvent.click(screen.getByRole("button", { name: "Master" }));
			expect(overrideCardsStage).not.toHaveBeenCalled();
			fireEvent.click(screen.getByRole("button", { name: "Move to Master" }));

			expect(overrideCardsStage).toHaveBeenCalledTimes(1);
			const [cards, stage] = overrideCardsStage.mock.calls[0];
			expect(stage.name).toBe("Master");
			expect(cards.every((c: { pool: string }) => c.pool === "script")).toBe(
				true,
			);
			expect(cards.length).toBeGreaterThanOrEqual(2);
			expect(refresh).toHaveBeenCalled();
			expect(screen.queryByText("2 selected")).toBeNull();
		});

		it("selects everything with Select all and a shift-click run", () => {
			renderStagePage("Apprentice", {}, { symbols: ["ม", "ก", "ข", "ค"] });

			fireEvent.click(screen.getByLabelText("Select all"));
			expect(screen.getByText("4 selected")).toBeTruthy();
			fireEvent.click(screen.getByText("Clear"));
			expect(screen.queryByText(/selected/)).toBeNull();

			const [first, , third] = ["ม", "ก", "ข"].map((c) =>
				screen.getByLabelText(`Select ${c}`),
			);
			fireEvent.click(first);
			fireEvent.click(third, { shiftKey: true });
			expect(screen.getByText("3 selected")).toBeTruthy();
		});

		it("only counts what the filter still shows", () => {
			renderStagePage("Apprentice", {}, { symbols: ["ม", "ก"] });

			fireEvent.click(screen.getByLabelText("Select all"));
			expect(screen.getByText("2 selected")).toBeTruthy();
			fireEvent.change(screen.getByLabelText("Filter items"), {
				target: { value: "ม" },
			});
			expect(screen.getByText("1 selected")).toBeTruthy();
		});
	});

	describe("due view", () => {
		it("lists items waiting for review, with their stage", () => {
			renderStagePage("Due", {}, { symbols: ["ม"] });

			expect(screen.getByText("Waiting for review")).toBeTruthy();
			expect(screen.getByLabelText("Select ม")).toBeTruthy();
		});

		it("is empty when nothing is due", () => {
			renderStagePage("Due");

			expect(screen.getByText("Nothing is waiting for review.")).toBeTruthy();
		});
	});
});
