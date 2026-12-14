import type {
	ApprenticeLimits,
	CustomMnemonic,
	CustomWord,
	PendingCatchUp,
	SessionSummary,
} from "../../domain/shared/types";

export interface LearnerStateRepository {
	getCompletedLessons(): number[];
	addCompletedLesson(n: number): void;
	removeCompletedLesson(n: number): void;
	getCurrentLesson(): number | null;
	setCurrentLesson(n: number | null): void;
	getSessionHistory(): SessionSummary[];
	addSession(summary: SessionSummary): void;
	getAchievements(): string[];
	addAchievement(id: string): void;
	getPendingCatchUps(): PendingCatchUp[];
	addPendingCatchUp(lessonNumber: number, cardIds: string[]): void;
	clearPendingCatchUp(lessonNumber: number): void;
	getApprenticeLimits(): ApprenticeLimits;
	setApprenticeLimits(limits: ApprenticeLimits): void;
	getReviewBatchSize(): number;
	setReviewBatchSize(size: number): void;
	getCustomMnemonics(): Record<string, CustomMnemonic>;
	setCustomMnemonic(key: string, mnemonic: CustomMnemonic | null): void;
	getMyWords(): Record<string, string>;
	addMyWord(thai: string, addedAt: string): void;
	removeMyWord(thai: string): void;
	getCustomWords(): Record<string, CustomWord>;
	setCustomWord(thai: string, word: CustomWord | null): void;
	reset(): void;
	exportData(): string;
	importData(json: string): void;
}
