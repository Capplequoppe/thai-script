import type { LearnerState } from "../../domain/shared/types";

/**
 * A copy whose collections are new objects. `storage.load()` returns its
 * cached state live and saves edit it in place, so without this a memo keyed
 * on, say, `state.vocabCards` never sees an added or rescheduled card.
 */
export function snapshotState(state: LearnerState): LearnerState {
	return {
		...state,
		completedLessons: [...state.completedLessons],
		cards: { ...state.cards },
		vocabCards: { ...state.vocabCards },
		grammarCards: { ...state.grammarCards },
		sentenceCards: { ...state.sentenceCards },
	};
}
