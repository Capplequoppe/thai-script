import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Button } from "@/presentation/components/ui/button";
import { Card } from "@/presentation/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/presentation/components/ui/dialog";
import { Progress } from "@/presentation/components/ui/progress";
import { resolveLessonContent } from "../../domain/script/data/lessonContent";
import { lessonEntryByPosition } from "../../domain/script/data/lessonSequence";
import type { PropertyCard } from "../../domain/shared/types";
import { getLessonFormat } from "../../infrastructure/settings/LessonFormatSettings";
import { SectionHeader } from "../components/atoms/SectionHeader";
import { SessionStatGrid } from "../components/molecules/SessionStatGrid";
import { AchievementBadge } from "../components/organisms/AchievementBadge";
import { LessonGlance } from "../components/organisms/LessonGlance";
import { LessonIntro } from "../components/organisms/LessonIntro";
import { MultipleChoice } from "../components/organisms/MultipleChoice";
import { useApp } from "../hooks/useApp";
import { useSessionFlow } from "../hooks/useSessionFlow";

type Phase = "intro" | "quiz" | "complete";

export function LessonPage() {
	const { lessonNumber } = useParams<{ lessonNumber: string }>();
	const num = Number(lessonNumber);
	const navigate = useNavigate();
	const { lesson, refresh, checkAchievements } = useApp();

	const [phase, setPhase] = useState<Phase>("intro");
	const [cards, setCards] = useState<PropertyCard[]>([]);
	const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
	const flow = useSessionFlow(cards.length);

	const achievementsCheckedRef = useRef(false);
	const [newAchievements, setNewAchievements] = useState<string[]>([]);

	const summary = useMemo(() => {
		try {
			return lesson.getScriptSummary(num);
		} catch {
			return null;
		}
	}, [lesson, num]);

	// What this lesson serves — video or deck. Resolved from the declared
	// sequence, independently of `summary`: a lesson can be declared in the
	// sequence and still fail to resolve content (an "unresolvable" lesson
	// must never read the same as one that doesn't exist at all).
	const contentResolution = useMemo(() => {
		const entry = lessonEntryByPosition(num);
		if (!entry) return { status: "undeclared" as const };
		return resolveLessonContent(entry.id, getLessonFormat());
	}, [num]);

	useEffect(() => {
		if (flow.isComplete) {
			lesson.completeScript(num);
			refresh();
			setPhase("complete");
		}
	}, [flow.isComplete, lesson, num, refresh]);

	useEffect(() => {
		if (phase === "complete" && !achievementsCheckedRef.current) {
			achievementsCheckedRef.current = true;
			const sessionSummary = {
				sessionId: `lesson-${num}-${Date.now()}`,
				completedAt: new Date().toISOString(),
				type: "lesson" as const,
				durationMs: 0,
				totalCards: flow.correct + flow.incorrect,
				correctCount: flow.correct,
				incorrectCount: flow.incorrect,
				accuracy: flow.accuracy.percentage,
				newCardsGraduated: 0,
			};
			const ids = checkAchievements(sessionSummary);
			setNewAchievements(ids);
		}
	}, [
		phase,
		num,
		flow.correct,
		flow.incorrect,
		flow.accuracy.percentage,
		checkAchievements,
	]);

	if (!summary) {
		return (
			<div className="text-center py-8">
				<p style={{ color: "var(--color-text-muted)" }}>Lesson not found</p>
				<Button variant="link" className="mt-4" onClick={() => navigate("/")}>
					Go Home
				</Button>
			</div>
		);
	}

	if (contentResolution.status !== "resolved") {
		return (
			<div className="text-center py-8">
				<p style={{ color: "var(--color-text-muted)" }}>
					{contentResolution.status === "unresolvable"
						? contentResolution.reason
						: "Lesson not found"}
				</p>
				<Button variant="link" className="mt-4" onClick={() => navigate("/")}>
					Go Home
				</Button>
			</div>
		);
	}

	// A finished lesson can be watched again; there is nothing to start.
	const revisiting =
		phase === "intro" && lesson.getCompletedScriptLessons().includes(num);
	const nothingToQuiz = [
		summary.consonants,
		summary.vowels,
		summary.toneMarks,
		summary.rareVowels,
		summary.numerals,
		summary.toneRules,
	].every((items) => items.length === 0);

	const handleIntroComplete = () => {
		if (revisiting) {
			if (window.history.state?.idx > 0) navigate(-1);
			else navigate("/");
			return;
		}
		try {
			const result = lesson.startScript(num);
			if (!result) {
				setBlockedMessage(
					"Too many apprentice items. Review your existing cards before starting new lessons.",
				);
				return;
			}
			setCards(result.cards);
			// A lesson that teaches no symbol has nothing to quiz, and the quiz
			// finishing is otherwise the only thing that completes a lesson —
			// `useSessionFlow` never reads zero cards as complete. Without this
			// the learner is left on lesson 1 for good.
			if (result.cards.length === 0) {
				lesson.completeScript(num);
				setPhase("complete");
			} else setPhase("quiz");
			refresh();
		} catch (e) {
			setBlockedMessage((e as Error).message);
		}
	};

	if (phase === "intro") {
		return (
			<div>
				<h1
					className="text-xl font-bold mb-1"
					style={{ color: "var(--color-text)" }}
				>
					Lesson {num}
				</h1>
				<p
					className="text-sm mb-6"
					style={{ color: "var(--color-text-muted)" }}
				>
					{summary.focus}
				</p>
				{revisiting && (
					<p className="text-sm mb-4">
						Revisiting a finished lesson. Your reviews stay as they are.
					</p>
				)}
				{getLessonFormat() === "video" &&
					contentResolution.content.kind === "deck" && (
						<p
							className="text-sm mb-4"
							style={{ color: "var(--color-text-muted)" }}
						>
							No video was made for this lesson, so this is the new format.{" "}
							<button
								type="button"
								className="underline"
								onClick={() => navigate("/videos")}
							>
								Video library
							</button>
						</p>
					)}
				{!revisiting && (
					<LessonGlance
						summary={summary}
						onSkip={(stage) => {
							try {
								lesson.skipScript(num, stage);
							} catch (e) {
								setBlockedMessage((e as Error).message);
								return;
							}
							refresh();
							const next = lesson.getNextScript();
							navigate(next ? `/lesson/${next}` : "/");
						}}
					/>
				)}
				<LessonIntro
					finishLabel={
						revisiting ? "Done" : nothingToQuiz ? "Finish lesson" : undefined
					}
					summary={summary}
					content={contentResolution.content}
					onComplete={handleIntroComplete}
				/>

				<Dialog
					open={blockedMessage !== null}
					onOpenChange={(open) => {
						if (!open) {
							setBlockedMessage(null);
							navigate("/");
						}
					}}
				>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>Can't start quiz yet</DialogTitle>
							<DialogDescription>{blockedMessage}</DialogDescription>
						</DialogHeader>
						<DialogFooter>
							<Button
								onClick={() => {
									setBlockedMessage(null);
									navigate("/");
								}}
							>
								Go to Reviews
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		);
	}

	const currentLessonCard = cards[flow.cardIdx];
	if (phase === "quiz" && currentLessonCard) {
		const liveTotal = flow.correct + flow.incorrect;
		const liveAccuracy =
			liveTotal > 0 ? `${Math.round((flow.correct / liveTotal) * 100)}%` : "—";

		return (
			<div>
				{/* Session header HUD */}
				<div className="mb-4">
					<div className="flex items-center justify-between mb-2">
						<span
							className="text-sm font-semibold"
							style={{ color: "var(--color-text)" }}
						>
							Lesson Session
						</span>
						<span
							className="text-sm"
							style={{ color: "var(--color-text-muted)" }}
						>
							{flow.cardIdx + 1} / {cards.length}
						</span>
						<span
							className="text-sm"
							style={{ color: "var(--color-text-muted)" }}
						>
							Acc: {liveAccuracy}
						</span>
						<button
							type="button"
							onClick={() => navigate("/")}
							className="text-lg leading-none"
							style={{ color: "var(--color-text-muted)" }}
							title="End session"
						>
							✕
						</button>
					</div>
					<Progress
						value={((flow.cardIdx + 1) / cards.length) * 100}
						className="h-1.5"
					/>
				</div>
				<MultipleChoice card={currentLessonCard} onAnswer={flow.advance} />
			</div>
		);
	}

	// Complete phase
	const totalCardsCount = flow.correct + flow.incorrect;
	const accuracy = flow.accuracy;

	return (
		<div className="space-y-6 py-8">
			<div className="text-center">
				<div className="text-5xl mb-3" style={{ color: "var(--color-accent)" }}>
					✦
				</div>
				<h1
					className="text-2xl font-semibold"
					style={{ color: "var(--color-text)" }}
				>
					Session Complete
				</h1>
				<p
					className="text-sm mt-1"
					style={{ color: "var(--color-text-muted)" }}
				>
					{totalCardsCount > 0
						? `${accuracy.percentage}% accuracy`
						: "Nothing to quiz in this one — it is done."}
				</p>
			</div>

			{totalCardsCount > 0 && (
				<SessionStatGrid
					totalLabel="Cards"
					total={totalCardsCount}
					correct={flow.correct}
					accuracy={accuracy.percentage}
				/>
			)}

			{newAchievements.length > 0 && (
				<Card className="p-4">
					<SectionHeader className="mb-3">Achievement Unlocked!</SectionHeader>
					<div className="flex gap-4 flex-wrap justify-center">
						{newAchievements.map((id) => (
							<AchievementBadge key={id} id={id} unlocked size="sm" />
						))}
					</div>
				</Card>
			)}

			<div className="space-y-3">
				<Button className="w-full" onClick={() => navigate("/")}>
					Back to Home
				</Button>
			</div>
		</div>
	);
}
