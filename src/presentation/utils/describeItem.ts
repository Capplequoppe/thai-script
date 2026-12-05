import type { StudyItem } from "../../domain/study/DrillService";
import { itemOfKey, poolOfItemKey } from "../../domain/study/itemKey";
import type { AppContextValue } from "../context/AppContext";

/** How an item is named in a list: its Thai (or title), and what it is. */
export function describeItem(
	item: StudyItem,
	app: Pick<AppContextValue, "vocab" | "lesson">,
): { title: string; detail: string } {
	const id = itemOfKey(item.key);
	switch (poolOfItemKey(item.key)) {
		case "vocab": {
			const word = app.vocab.getAllWords().find((e) => e.thai === id);
			return { title: id, detail: word?.english ?? "word" };
		}
		case "grammar":
			return {
				title: app.lesson.getGrammarEntry(id)?.title ?? id,
				detail: "grammar",
			};
		case "sentence": {
			const entry = app.lesson.getSentenceEntry(id);
			return { title: entry?.thai ?? id, detail: entry?.english ?? "sentence" };
		}
		default:
			return id.startsWith("tone-")
				? { title: item.cards[0]?.question ?? id, detail: "tone rule" }
				: { title: id, detail: "script" };
	}
}
