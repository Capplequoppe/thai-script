import {
	createContext,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";
import { ConductReviewUseCase } from "../../application/use-cases/ConductReviewUseCase";
import { ManageDataUseCase } from "../../application/use-cases/ManageDataUseCase";
import { ManageItemsUseCase } from "../../application/use-cases/ManageItemsUseCase";
import { PlayGameUseCase } from "../../application/use-cases/PlayGameUseCase";
import { QueryDashboardUseCase } from "../../application/use-cases/QueryDashboardUseCase";
import { StartLessonUseCase } from "../../application/use-cases/StartLessonUseCase";
import { GameItemSelectionService } from "../../domain/game/services/GameItemSelectionService";
import { LookAlikeGameItemSource } from "../../domain/game/services/LookAlikeGameItemSource";
import { MinimalPairGameItemSource } from "../../domain/game/services/MinimalPairGameItemSource";
import { SentenceGameItemSource } from "../../domain/game/services/SentenceGameItemSource";
import { SymbolGameItemSource } from "../../domain/game/services/SymbolGameItemSource";
import { ToneGameItemSource } from "../../domain/game/services/ToneGameItemSource";
import { WordGameItemSource } from "../../domain/game/services/WordGameItemSource";
import type { GameHistoryEntry } from "../../domain/game/types";
import grammarData from "../../domain/grammar/data/grammar.json";
import { GrammarService } from "../../domain/grammar/services/GrammarLessonService";
import type { GrammarEntry } from "../../domain/grammar/types";
import type { ConversationPracticePort } from "../../domain/ports/ConversationPracticePort";
import { courseOrderFor } from "../../domain/recovery/courseOrder";
import {
	isRecoverySnapshot,
	RecoveryService,
	type RecoverySnapshot,
} from "../../domain/recovery/RecoveryService";
import { LearningService } from "../../domain/script/services/ScriptLessonService";
import sentenceData from "../../domain/sentence/data/sentences.json";
import { SentenceCoverageSelector } from "../../domain/sentence/services/SentenceCoverageSelector";
import { SentenceService } from "../../domain/sentence/services/SentenceLessonService";
import type { SentenceEntry } from "../../domain/sentence/types";
import { ReviewService } from "../../domain/session/services/ReviewService";
import { AchievementService } from "../../domain/shared/services/AchievementService";
import {
	ApprenticeService,
	MAX_APPRENTICE_ITEMS,
} from "../../domain/shared/services/ApprenticeService";
import { LeechService } from "../../domain/shared/services/LeechService";
import type { LearnerState, SessionSummary } from "../../domain/shared/types";
import { CustomMnemonicService } from "../../domain/study/CustomMnemonicService";
import { DrillService } from "../../domain/study/DrillService";
import toneMinimalPairData from "../../domain/vocabulary/data/tone-minimal-pairs.json";
import vocabularyData from "../../domain/vocabulary/data/vocabulary.json";
import { CustomWordService } from "../../domain/vocabulary/services/CustomWordService";
import { VocabularyService } from "../../domain/vocabulary/services/VocabularyLessonService";
import type {
	ToneMinimalPairGroup,
	VocabEntry,
} from "../../domain/vocabulary/types";
import { HttpConversationPracticeClient } from "../../infrastructure/conversation/HttpConversationPracticeClient";
import { NotificationScheduler } from "../../infrastructure/notifications/NotificationScheduler";
import { LocalStorageJsonStore } from "../../infrastructure/persistence/JsonStore";
import { LocalStorageAdapter } from "../../infrastructure/persistence/Storage";
import {
	getDrillDict,
	StorageCardRepository,
} from "../../infrastructure/persistence/StorageCardRepository";
import {
	GAME_HISTORY_STORAGE_KEY,
	isGameHistoryEntryArray,
	StorageGameHistoryRepository,
} from "../../infrastructure/persistence/StorageGameHistoryRepository";
import { StorageLearnerStateRepository } from "../../infrastructure/persistence/StorageLearnerStateRepository";
import { snapshotState } from "./snapshotState";

const storage = new LocalStorageAdapter();
const cardRepo = new StorageCardRepository(storage);
const stateRepo = new StorageLearnerStateRepository(storage);
// One array behind every service that reads vocabulary; the learner's own
// words are put into it, here and whenever they change.
const allVocabulary: VocabEntry[] = [...(vocabularyData as VocabEntry[])];
const customWordService = new CustomWordService(
	stateRepo,
	cardRepo,
	allVocabulary,
);
customWordService.load();
const mnemonicService = new CustomMnemonicService(stateRepo);
const drillService = new DrillService(
	cardRepo,
	new StorageCardRepository(storage, getDrillDict),
	stateRepo,
);
const apprenticeService = new ApprenticeService(
	cardRepo,
	MAX_APPRENTICE_ITEMS,
	stateRepo,
);
const leechService = new LeechService(cardRepo);
const learningService = new LearningService(
	cardRepo,
	stateRepo,
	apprenticeService,
);
const reviewService = new ReviewService(cardRepo, stateRepo, {
	// Sentence sessions are chosen by coverage of the material rather than
	// by per-card overdueness — see `SentenceCoverageSelector`.
	sentence: new SentenceCoverageSelector(
		sentenceData as unknown as SentenceEntry[],
	),
});
const vocabularyService = new VocabularyService(
	cardRepo,
	stateRepo,
	allVocabulary,
	apprenticeService,
);
const grammarService = new GrammarService(
	cardRepo,
	grammarData as unknown as GrammarEntry[],
	apprenticeService,
	allVocabulary,
);
const sentenceService = new SentenceService(
	cardRepo,
	sentenceData as unknown as SentenceEntry[],
	vocabularyService,
	apprenticeService,
);
const notificationScheduler = new NotificationScheduler();
// The local conversation backend. Constructed unconditionally: it holds no
// connection, and an unreachable backend is a `"unavailable"` result the
// page renders, never a construction-time failure (the deployed GitHub
// Pages build can never reach it at all).
const conversationPractice = new HttpConversationPracticeClient();
const achievementService = new AchievementService();

const lessonUseCase = new StartLessonUseCase(
	learningService,
	vocabularyService,
	grammarService,
	sentenceService,
);
// Runs once per app boot, before `AppProvider`'s first `storage.load()` — so
// the very first state the UI sees already reflects any backfilled cards.
// See CONTEXT.md / the reconcile plan for why this is safe to run
// unconditionally (additive-only, no SRS-state loss for existing cards).
lessonUseCase.reconcileAllContent();
const reviewUseCase = new ConductReviewUseCase(
	reviewService,
	notificationScheduler,
);
const dashboardUseCase = new QueryDashboardUseCase(
	cardRepo,
	apprenticeService,
	leechService,
);
const dataUseCase = new ManageDataUseCase(stateRepo);
const itemsUseCase = new ManageItemsUseCase(cardRepo);
// The undo copy of a comeback plan, under its own key so it is never part of
// an exported progress file.
const recoveryService = new RecoveryService(
	cardRepo,
	new LocalStorageJsonStore<RecoverySnapshot | null>(
		"thai-recovery-snapshot",
		isRecoverySnapshot,
	),
	courseOrderFor(allVocabulary, grammarData as unknown as GrammarEntry[]),
);
// Game history lives under its own localStorage key, never inside
// `thai-srs-state` — a practice log must survive an SRS reset (CONTEXT.md).
const gameHistoryRepo = new StorageGameHistoryRepository(
	new LocalStorageJsonStore<GameHistoryEntry[]>(
		GAME_HISTORY_STORAGE_KEY,
		isGameHistoryEntryArray,
	),
);
const gameUseCase = new PlayGameUseCase(
	new GameItemSelectionService(
		[
			new SymbolGameItemSource(cardRepo),
			new WordGameItemSource(cardRepo, allVocabulary),
			new SentenceGameItemSource(
				cardRepo,
				sentenceData as unknown as SentenceEntry[],
			),
		],
		cardRepo,
		new ToneGameItemSource(cardRepo, allVocabulary),
	),
	gameHistoryRepo,
	// Read-only, and read fresh per round: what is unlocked changes as the
	// learner graduates vocabulary and learns grammar. The use case receives
	// this closure, never `grammarService` itself, so it stays incapable of
	// writing a card (SRS isolation, see PlayGameUseCase's class doc).
	() => grammarService.getUnlockedGrammarPoints(),
	// Which words sound alike comes from a generated data file, not from
	// anything computed at runtime — see `scripts/generate-tone-minimal-
	// pairs.py` for why neither `romanization` nor `syllables` can decide it.
	new MinimalPairGameItemSource(
		cardRepo,
		allVocabulary,
		toneMinimalPairData as ToneMinimalPairGroup[],
	),
	// Look-alikes are computed at runtime from the learned words' romanization.
	new LookAlikeGameItemSource(cardRepo, allVocabulary),
);

export interface AppContextValue {
	state: LearnerState;
	refresh: () => void;
	lesson: StartLessonUseCase;
	review: ConductReviewUseCase;
	dashboard: QueryDashboardUseCase;
	data: ManageDataUseCase;
	items: ManageItemsUseCase;
	recovery: RecoveryService;
	mnemonics: CustomMnemonicService;
	customWords: CustomWordService;
	drill: DrillService;
	vocab: VocabularyService;
	sentence: SentenceService;
	game: PlayGameUseCase;
	conversationPractice: ConversationPracticePort;
	checkAchievements: (summary: SessionSummary) => string[];
}

export const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<LearnerState>(() =>
		snapshotState(storage.load()),
	);

	const refresh = useCallback(() => {
		setState(snapshotState(storage.load()));
	}, []);

	const checkAchievements = useCallback((summary: SessionSummary): string[] => {
		const freshState = storage.load();
		const newIds = achievementService.checkNewAchievements(freshState, summary);
		for (const id of newIds) {
			stateRepo.addAchievement(id);
		}
		return newIds;
	}, []);

	useEffect(() => {
		reviewUseCase.getForecast();

		const handleVisibility = () => {
			if (document.visibilityState === "visible") {
				refresh();
			}
		};
		document.addEventListener("visibilitychange", handleVisibility);
		return () =>
			document.removeEventListener("visibilitychange", handleVisibility);
	}, [refresh]);

	const value = useMemo<AppContextValue>(
		() => ({
			state,
			refresh,
			lesson: lessonUseCase,
			review: reviewUseCase,
			dashboard: dashboardUseCase,
			data: dataUseCase,
			items: itemsUseCase,
			recovery: recoveryService,
			mnemonics: mnemonicService,
			customWords: customWordService,
			drill: drillService,
			vocab: vocabularyService,
			sentence: sentenceService,
			game: gameUseCase,
			conversationPractice,
			checkAchievements,
		}),
		[state, refresh, checkAchievements],
	);

	return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
