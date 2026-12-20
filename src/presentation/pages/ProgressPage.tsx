import { useState } from "react";
import { useNavigate } from "react-router";
import { Badge } from "@/presentation/components/ui/badge";
import { Card } from "@/presentation/components/ui/card";
import { lessonSequence } from "../../domain/script/data/lessonSequence";
import { SectionHeader } from "../components/atoms/SectionHeader";
import { ConfirmDialog } from "../components/molecules/ConfirmDialog";
import {
	ACHIEVEMENT_DEFS,
	AchievementBadge,
} from "../components/organisms/AchievementBadge";
import { HeatmapWidget } from "../components/organisms/HeatmapWidget";
import { LessonPath } from "../components/organisms/LessonPath";
import { Button } from "../components/ui/button";
import { useApp } from "../hooks/useApp";
import {
	isItemDue,
	representativeStage,
	useStageGroups,
} from "../hooks/useStageGroups";

const STAGE_TILES = [
	{ name: "Apprentice", key: "apprentice", color: "var(--color-apprentice)" },
	{ name: "Guru", key: "guru", color: "var(--color-guru)" },
	{ name: "Master", key: "master", color: "var(--color-master)" },
	{
		name: "Enlightened",
		key: "enlightened",
		color: "var(--color-enlightened)",
	},
	{ name: "Burned", key: "burned", color: "var(--color-burned)" },
] as const;

function StageTile({
	label,
	count,
	color,
	badge = false,
	onClick,
}: {
	label: string;
	count: number;
	color: string;
	badge?: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-label={`${label}: ${count} items`}
			className="text-center"
		>
			<Card className="rounded-xl p-3">
				<div className="text-xl font-bold" style={{ color }}>
					{count}
				</div>
				{badge ? (
					<Badge style={{ background: color }}>{label}</Badge>
				) : (
					<div className="text-xs" style={{ color: "var(--color-text-muted)" }}>
						{label}
					</div>
				)}
			</Card>
		</button>
	);
}

export function ProgressPage() {
	const { state, dashboard, data, refresh } = useApp();
	const navigate = useNavigate();
	const [resetOpen, setResetOpen] = useState(false);
	const completed = new Set(state.completedLessons);
	const totalCards = Object.keys(state.cards).length;
	const groups = useStageGroups();
	// Items, not cards, across every pool — the same grouping the lists
	// behind these tiles use, so a tile's number is the length of its list.
	const now = Date.now();
	const stages = {
		apprentice: 0,
		guru: 0,
		master: 0,
		enlightened: 0,
		burned: 0,
	};
	let dueItems = 0;
	for (const pool of Object.values(groups)) {
		for (const item of pool.values()) {
			const name = representativeStage(item.cards).name.toLowerCase();
			stages[name as keyof typeof stages] += 1;
			if (isItemDue(item, now)) dueItems += 1;
		}
	}
	const itemStages = stages;
	const totalStaged =
		stages.apprentice +
		stages.guru +
		stages.master +
		stages.enlightened +
		stages.burned;
	const grammarStages = dashboard.getStageCounts("grammar");
	const totalGrammarStaged =
		grammarStages.apprentice +
		grammarStages.guru +
		grammarStages.master +
		grammarStages.enlightened +
		grammarStages.burned;
	// The first declared lesson not yet completed — read from the sequence,
	// not `length + 1`, so a merge-produced gap resolves to the gap itself.
	const nextLesson =
		lessonSequence.find((entry) => !completed.has(entry.position))?.position ??
		null;

	return (
		<div className="space-y-8 py-4">
			<h1 className="text-2xl font-bold">Progress</h1>

			{/* SRS Stage Stats — each tile opens the list of its items */}
			<div className="grid grid-cols-3 gap-3 text-center">
				{STAGE_TILES.slice(0, 3).map(({ name, key, color }) => (
					<StageTile
						key={name}
						label={name}
						count={itemStages[key]}
						color={color}
						badge
						onClick={() => navigate(`/progress/${name}`)}
					/>
				))}
			</div>
			<div className="grid grid-cols-3 gap-3 text-center">
				{STAGE_TILES.slice(3).map(({ name, key, color }) => (
					<StageTile
						key={name}
						label={name}
						count={itemStages[key]}
						color={color}
						badge
						onClick={() => navigate(`/progress/${name}`)}
					/>
				))}
				<StageTile
					label="Due"
					count={dueItems}
					color="var(--color-accent)"
					onClick={() => navigate("/progress/Due")}
				/>
			</div>

			{/* 5-segment mastery bar */}
			{totalStaged > 0 && (
				<div>
					<div
						className="flex justify-between text-xs mb-1"
						style={{ color: "var(--color-text-muted)" }}
					>
						<span>Items in learning</span>
						<span>{totalCards} cards</span>
					</div>
					<div
						className="w-full h-3 rounded-full overflow-hidden flex"
						style={{ background: "var(--color-surface-2)" }}
					>
						<div
							className="h-full"
							style={{
								width: `${(stages.apprentice / totalStaged) * 100}%`,
								background: "var(--color-apprentice)",
							}}
						/>
						<div
							className="h-full"
							style={{
								width: `${(stages.guru / totalStaged) * 100}%`,
								background: "var(--color-guru)",
							}}
						/>
						<div
							className="h-full"
							style={{
								width: `${(stages.master / totalStaged) * 100}%`,
								background: "var(--color-master)",
							}}
						/>
						<div
							className="h-full"
							style={{
								width: `${(stages.enlightened / totalStaged) * 100}%`,
								background: "var(--color-enlightened)",
							}}
						/>
						<div
							className="h-full"
							style={{
								width: `${(stages.burned / totalStaged) * 100}%`,
								background: "var(--color-burned)",
							}}
						/>
					</div>
				</div>
			)}

			{/* Grammar SRS Stage Stats */}
			{totalGrammarStaged > 0 && (
				<div>
					<SectionHeader className="mb-3">Grammar Stages</SectionHeader>
					<div className="grid grid-cols-3 gap-3 text-center">
						<Card className="rounded-xl p-3">
							<div
								className="text-xl font-bold"
								style={{ color: "var(--color-apprentice)" }}
							>
								{grammarStages.apprentice}
							</div>
							<Badge style={{ background: "var(--color-apprentice)" }}>
								Apprentice
							</Badge>
						</Card>
						<Card className="rounded-xl p-3">
							<div
								className="text-xl font-bold"
								style={{ color: "var(--color-guru)" }}
							>
								{grammarStages.guru}
							</div>
							<Badge style={{ background: "var(--color-guru)" }}>Guru</Badge>
						</Card>
						<Card className="rounded-xl p-3">
							<div
								className="text-xl font-bold"
								style={{ color: "var(--color-master)" }}
							>
								{grammarStages.master}
							</div>
							<Badge style={{ background: "var(--color-master)" }}>
								Master
							</Badge>
						</Card>
					</div>
					<div className="grid grid-cols-3 gap-3 text-center mt-3">
						<Card className="rounded-xl p-3">
							<div
								className="text-xl font-bold"
								style={{ color: "var(--color-enlightened)" }}
							>
								{grammarStages.enlightened}
							</div>
							<Badge style={{ background: "var(--color-enlightened)" }}>
								Enlightened
							</Badge>
						</Card>
						<Card className="rounded-xl p-3">
							<div
								className="text-xl font-bold"
								style={{ color: "var(--color-burned)" }}
							>
								{grammarStages.burned}
							</div>
							<Badge style={{ background: "var(--color-burned)" }}>
								Burned
							</Badge>
						</Card>
					</div>
				</div>
			)}

			{/* Study Heatmap */}
			{state.sessionHistory.length > 0 && (
				<Card className="p-4">
					<HeatmapWidget sessions={state.sessionHistory} />
				</Card>
			)}

			{/* Lesson Path */}
			<div>
				<SectionHeader className="mb-4">Script Lesson Progress</SectionHeader>
				<LessonPath
					completedLessons={completed}
					nextAvailable={nextLesson}
					onLessonClick={(n) => {
						if (completed.has(n) || n === nextLesson) navigate(`/lesson/${n}`);
					}}
				/>
			</div>

			{/* Achievements */}
			<div>
				<SectionHeader className="mb-4">Achievements</SectionHeader>
				<div className="flex flex-wrap gap-4">
					{ACHIEVEMENT_DEFS.map((def) => (
						<AchievementBadge
							key={def.id}
							id={def.id}
							unlocked={(state.achievements ?? []).includes(def.id)}
							size="md"
						/>
					))}
				</div>
			</div>

			{/* Session history */}
			{state.sessionHistory.length > 0 && (
				<div>
					<SectionHeader className="mb-3">
						Session History ({state.sessionHistory.length})
					</SectionHeader>
					<div className="space-y-2 max-h-60 overflow-y-auto">
						{[...state.sessionHistory].reverse().map((s, i) => (
							<Card
								key={`session-${i}-${s.type}`}
								className="flex justify-between items-center rounded-lg px-4 py-2 text-sm"
							>
								<span className="capitalize">{s.type}</span>
								<span>{s.totalCards} cards</span>
								<span
									style={{
										color:
											s.accuracy >= 80
												? "var(--color-master)"
												: s.accuracy >= 50
													? "var(--color-guru)"
													: "var(--color-danger)",
									}}
								>
									{s.accuracy}%
								</span>
							</Card>
						))}
					</div>
				</div>
			)}

			{/* Reset */}
			<div className="pt-4">
				<Button
					type="button"
					onClick={() => setResetOpen(true)}
					size="sm"
					variant="destructive"
				>
					Reset All Progress
				</Button>
			</div>
			<ConfirmDialog
				open={resetOpen}
				onOpenChange={setResetOpen}
				title="Reset All Progress"
				description="This will erase all progress. This action cannot be undone."
				confirmLabel="Reset"
				isDestructive
				onConfirm={() => {
					data.reset();
					refresh();
					navigate("/");
				}}
			/>
		</div>
	);
}
