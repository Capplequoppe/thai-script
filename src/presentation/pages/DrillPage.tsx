import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/presentation/components/ui/button";
import { Progress } from "@/presentation/components/ui/progress";
import type { RecallRating, SessionSummary } from "../../domain/shared/types";
import type { StudyItem } from "../../domain/study/DrillService";
import { SectionHeader } from "../components/atoms/SectionHeader";
import { ItemTools } from "../components/organisms/ItemTools";
import { ReviewCard } from "../components/organisms/ReviewCard";
import { useApp } from "../hooks/useApp";
import { useReviewSession } from "../hooks/useReviewSession";
import { describeItem } from "../utils/describeItem";

/** Unsearched, only the hardest items are listed. */
const LIST_CAP = 20;

function ItemRow({ item }: { item: StudyItem }) {
	const app = useApp();
	const [open, setOpen] = useState(false);
	const { title, detail } = describeItem(item, app);
	return (
		<li
			className="rounded-xl p-3 space-y-3"
			style={{ background: "var(--color-surface-2)" }}
		>
			<button
				type="button"
				aria-expanded={open}
				onClick={() => setOpen((v) => !v)}
				className="w-full flex items-baseline gap-3 text-left"
			>
				<span className="thai text-xl">{title}</span>
				<span
					className="text-sm flex-1 truncate"
					style={{ color: "var(--color-text-muted)" }}
				>
					{detail}
				</span>
				{item.lapses > 0 && (
					<span className="text-xs" style={{ color: "var(--color-danger)" }}>
						failed {item.lapses}×
					</span>
				)}
			</button>
			{open && <ItemTools itemKey={item.key} />}
		</li>
	);
}

export function DrillPage() {
	const app = useApp();
	const { drill, refresh } = app;
	const navigate = useNavigate();
	const [search, setSearch] = useState("");
	const [finished, setFinished] = useState<SessionSummary | null>(null);

	const start = useCallback(
		(maxCards?: number) => drill.startSession(maxCards),
		[drill],
	);
	const record = useCallback(
		(cardId: string, rating: RecallRating) => {
			const stage = drill.recordReview(cardId, rating);
			refresh();
			return stage;
		},
		[drill, refresh],
	);
	const end = useCallback(
		(session: Parameters<typeof drill.endSession>[0]) =>
			drill.endSession(session),
		[drill],
	);
	const session = useReviewSession(start, record, end);
	const current = session.currentCard;

	if (session.session && current) {
		const total = session.session.cards.length;
		return (
			<div>
				<div className="mb-4">
					<div className="flex items-center justify-between mb-2">
						<span className="text-sm font-semibold">Drill Session</span>
						<span
							className="text-sm"
							style={{ color: "var(--color-text-muted)" }}
						>
							{session.cardIdx + 1} / {total}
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
						value={((session.cardIdx + 1) / total) * 100}
						className="h-1.5"
					/>
				</div>
				<ReviewCard
					key={current.card.id}
					quiz={current}
					onRate={(rating) => {
						const result = session.handleReviewAdvance(rating);
						if (result) setFinished(result.summary);
					}}
				/>
			</div>
		);
	}

	const due = drill.getDueCount();
	const drilled = drill.getDrilledItems();
	const drilledKeys = new Set(drilled.map((item) => item.key));
	const query = search.trim().toLowerCase();
	const others = drill
		.getLearnedItems()
		.filter((item) => !drilledKeys.has(item.key));
	const matches = query
		? others.filter((item) => {
				const { title, detail } = describeItem(item, app);
				return `${title} ${detail}`.toLowerCase().includes(query);
			})
		: others;

	return (
		<div className="space-y-6 py-4">
			<h1 className="text-2xl font-bold">Drill</h1>
			<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
				Extra practice for hard items, on a fresh schedule of its own. Your
				normal reviews are not affected.
			</p>

			{finished && (
				<output className="block text-sm font-semibold">
					Drill session done: {finished.correctCount} of {finished.totalCards}{" "}
					correct.
				</output>
			)}

			<Button
				type="button"
				className="w-full"
				disabled={due === 0}
				onClick={() => {
					setFinished(null);
					session.startReview();
				}}
			>
				{due > 0 ? `Start drill (${due} due)` : "No drill cards due"}
			</Button>

			{drilled.length > 0 && (
				<section className="space-y-2">
					<SectionHeader>Drilling ({drilled.length})</SectionHeader>
					<ul className="space-y-2">
						{drilled.map((item) => (
							<ItemRow key={item.key} item={{ ...item, lapses: 0 }} />
						))}
					</ul>
				</section>
			)}

			<section className="space-y-2">
				<SectionHeader>Your items, hardest first</SectionHeader>
				<input
					type="text"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search by Thai or English..."
					aria-label="Search learned items"
					className="w-full px-4 py-2 rounded-xl text-sm outline-none"
					style={{
						background: "var(--color-surface-2)",
						color: "var(--color-text)",
						border: "1px solid var(--color-border)",
					}}
				/>
				{matches.length === 0 ? (
					<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
						{others.length === 0
							? "Items appear here once you have learned some."
							: "No matching items."}
					</p>
				) : (
					<ul className="space-y-2">
						{matches.slice(0, LIST_CAP).map((item) => (
							<ItemRow key={item.key} item={item} />
						))}
					</ul>
				)}
				{matches.length > LIST_CAP && (
					<p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
						{matches.length - LIST_CAP} more — search to find them.
					</p>
				)}
			</section>
		</div>
	);
}
