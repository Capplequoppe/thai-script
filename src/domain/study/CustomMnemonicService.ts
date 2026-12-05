import type { LearnerStateRepository } from "../ports/LearnerStateRepository";
import { itemOfKey, poolOfItemKey } from "./itemKey";

/** The learner's own mnemonics, kept apart from the ones the app ships. */
export class CustomMnemonicService {
	constructor(private readonly stateRepo: LearnerStateRepository) {}

	get(key: string): string {
		return this.stateRepo.getCustomMnemonics()[key]?.text ?? "";
	}

	/** Blank text removes the mnemonic. */
	set(key: string, text: string, now: string = new Date().toISOString()): void {
		const trimmed = text.trim();
		this.stateRepo.setCustomMnemonic(
			key,
			trimmed ? { text: trimmed, updatedAt: now } : null,
		);
	}

	count(): number {
		return Object.keys(this.stateRepo.getCustomMnemonics()).length;
	}

	/** A standalone file, for folding good mnemonics back into the app. */
	exportJson(now: string = new Date().toISOString()): string {
		const mnemonics = Object.entries(this.stateRepo.getCustomMnemonics())
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([key, { text, updatedAt }]) => ({
				key,
				pool: poolOfItemKey(key),
				item: itemOfKey(key),
				text,
				updatedAt,
			}));
		return JSON.stringify(
			{ format: "thai-srs-mnemonics", version: 1, exportedAt: now, mnemonics },
			null,
			2,
		);
	}
}
