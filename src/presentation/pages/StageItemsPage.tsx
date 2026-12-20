import { useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { CardPool } from "../../domain/shared/CardPool";
import { SrsStage } from "../../domain/srs/value-objects/SrsStage";
import { itemKeyOfCardId } from "../../domain/study/itemKey";
import { SectionHeader } from "../components/atoms/SectionHeader";
import { ConfirmDialog } from "../components/molecules/ConfirmDialog";
import { StageBadge } from "../components/molecules/StageBadge";
import {
	type ItemCard,
	StageOverrideSheet,
} from "../components/organisms/StageOverrideSheet";
import { useApp } from "../hooks/useApp";
import {
	CARD_POOL_ORDER,
	isItemDue,
	POOL_TITLES,
	propertyLabelForPool,
	representativeStage,
	STAGE_ORDER,
	type StageItem,
	useStageGroups,
} from "../hooks/useStageGroups";
import { withDottedCircles } from "../utils/thaiText";
import { propertyLabel } from "./LearnedItemsPage";

/** The list of items waiting for review, rather than one stage's items. */
const DUE = "Due";

const STAGE_COLORS: Record<string, string> = {
	Apprentice: "var(--color-apprentice)",
	Guru: "var(--color-guru)",
	Master: "var(--color-master)",
	Enlightened: "var(--color-enlightened)",
	Burned: "var(--color-burned)",
};

const STAGES_BY_NAME: Record<(typeof STAGE_ORDER)[number], SrsStage> = {
	Apprentice: SrsStage.APPRENTICE,
	Guru: SrsStage.GURU,
	Master: SrsStage.MASTER,
	Enlightened: SrsStage.ENLIGHTENED,
	Burned: SrsStage.BURNED,
};

const selectionKey = (item: Pick<StageItem, "pool" | "key">) =>
	`${item.pool}\u0000${item.key}`;

export function StageItemsPage() {
	const { items, drill, refresh } = useApp();
	const navigate = useNavigate();
	const { stage } = useParams<{ stage: string }>();
	const groupsByPool = useStageGroups();
	const [selected, setSelected] = useState<{
		pool: CardPool;
		key: string;
	} | null>(null);
	const [overrideOpen, setOverrideOpen] = useState(false);
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
	const [query, setQuery] = useState("");
	const [pendingStage, setPendingStage] = useState<SrsStage | null>(null);
	const lastPicked = useRef<string | null>(null);

	const isDueView = stage === DUE;
	// Read once per render of the list: "due" is a moment, not a stored fact.
	// biome-ignore lint/correctness/useExhaustiveDependencies: recomputed when the cards change, which is when due-ness can
	const now = useMemo(() => Date.now(), [groupsByPool]);

	const sections = useMemo(() => {
		const needle = query.trim().toLowerCase();
		const matches = (item: StageItem) =>
			needle === "" ||
			item.label.toLowerCase().includes(needle) ||
			(item.sub ?? "").toLowerCase().includes(needle);
		return CARD_POOL_ORDER.map((pool) => ({
			pool,
			items: [...groupsByPool[pool].values()].filter(
				(item) =>
					(isDueView
						? isItemDue(item, now)
						: representativeStage(item.cards).name === stage) && matches(item),
			),
		})).filter((section) => section.items.length > 0);
	}, [groupsByPool, stage, isDueView, now, query]);

	const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
	const totalCount = flat.length;
	const pickedItems = flat.filter((item) => picked.has(selectionKey(item)));
	// Only what is on screen counts: a search that hides a picked item must
	// not leave it silently included in the next bulk move.
	const pickedCount = pickedItems.length;

	const selectedItem = selected
		? (groupsByPool[selected.pool].get(selected.key) ?? null)
		: null;

	const overrideCards: ItemCard[] = useMemo(() => {
		if (!selectedItem) return [];
		return selectedItem.cards.map((card) => ({
			id: card.id,
			pool: selectedItem.pool,
			label: propertyLabelForPool(
				selectedItem.pool,
				card.property,
				propertyLabel,
			),
			currentStage: SrsStage.fromScheduleData(
				card.srs.learningStep,
				card.srs.interval,
			),
			nextReviewDate: card.srs.nextReviewDate,
		}));
	}, [selectedItem]);

	if (
		!stage ||
		!(stage === DUE || STAGE_ORDER.some((name) => name === stage))
	) {
		return (
			<div className="text-center py-16 space-y-4">
				<h1 className="text-2xl font-bold">Unknown stage</h1>
				<button
					type="button"
					onClick={() => navigate("/progress")}
					className="text-sm hover:underline"
					style={{ color: "var(--color-primary)" }}
				>
					&larr; Back to Progress
				</button>
			</div>
		);
	}

	const toggle = (item: StageItem, shift: boolean) => {
		const key = selectionKey(item);
		const next = new Set(picked);
		const anchor = lastPicked.current;
		if (shift && anchor && anchor !== key) {
			// Shift-click picks the whole run between the last click and this
			// one, in the order the list is shown.
			const from = flat.findIndex((i) => selectionKey(i) === anchor);
			const to = flat.findIndex((i) => selectionKey(i) === key);
			if (from >= 0 && to >= 0) {
				const [lo, hi] = from < to ? [from, to] : [to, from];
				const on = !picked.has(key);
				for (const run of flat.slice(lo, hi + 1)) {
					if (on) next.add(selectionKey(run));
					else next.delete(selectionKey(run));
				}
				lastPicked.current = key;
				setPicked(next);
				return;
			}
		}
		if (next.has(key)) next.delete(key);
		else next.add(key);
		lastPicked.current = key;
		setPicked(next);
	};

	const setGroup = (group: StageItem[], on: boolean) => {
		const next = new Set(picked);
		for (const item of group) {
			if (on) next.add(selectionKey(item));
			else next.delete(selectionKey(item));
		}
		setPicked(next);
	};

	const applyStage = (target: SrsStage) => {
		items.overrideCardsStage(
			pickedItems.flatMap((item) =>
				item.cards.map((card) => ({ id: card.id, pool: item.pool })),
			),
			target,
		);
		for (const item of pickedItems) {
			for (const card of item.cards)
				drill.endIfBurned(itemKeyOfCardId(card.id));
		}
		setPicked(new Set());
		lastPicked.current = null;
		setPendingStage(null);
		refresh();
	};

	const allPicked = totalCount > 0 && pickedCount === totalCount;

	return (
		<div className="space-y-6 py-4">
			<button
				type="button"
				onClick={() =>
					selectedItem ? setSelected(null) : navigate("/progress")
				}
				className="text-sm hover:underline"
				style={{ color: "var(--color-primary)" }}
			>
				&larr; {selectedItem ? "Back to list" : "Back to Progress"}
			</button>

			<div className="flex items-center gap-3">
				<h1 className="text-2xl font-bold">
					{isDueView ? "Waiting for review" : stage}
				</h1>
				{!selectedItem && !isDueView && <StageBadge stage={stage} />}
				{!selectedItem && (
					<span
						className="text-sm"
						style={{ color: "var(--color-text-muted)" }}
					>
						{totalCount} item{totalCount === 1 ? "" : "s"}
					</span>
				)}
			</div>

			{!selectedItem && (totalCount > 0 || query !== "") && (
				<div className="flex items-center gap-3">
					<input
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Filter by word or meaning"
						aria-label="Filter items"
						className="flex-1 rounded-lg border px-3 py-2 text-sm"
						style={{
							background: "var(--color-surface)",
							borderColor: "var(--color-border)",
						}}
					/>
					<label className="flex items-center gap-2 text-sm whitespace-nowrap">
						<input
							type="checkbox"
							checked={allPicked}
							onChange={(e) => setGroup(flat, e.target.checked)}
						/>
						Select all
					</label>
				</div>
			)}

			{!selectedItem && totalCount === 0 && (
				<p style={{ color: "var(--color-text-muted)" }}>
					{query !== ""
						? "Nothing matches that filter."
						: isDueView
							? "Nothing is waiting for review."
							: "No items are currently in this stage."}
				</p>
			)}

			{!selectedItem &&
				sections.map(({ pool, items: poolItems }) => {
					const poolPicked = poolItems.every((item) =>
						picked.has(selectionKey(item)),
					);
					return (
						<div key={pool} className="space-y-2">
							<div className="flex items-center justify-between">
								<SectionHeader className="mb-1">
									{POOL_TITLES[pool]} ({poolItems.length})
								</SectionHeader>
								<label className="flex items-center gap-2 text-xs">
									<input
										type="checkbox"
										checked={poolPicked}
										onChange={(e) => setGroup(poolItems, e.target.checked)}
										aria-label={`Select all ${POOL_TITLES[pool]}`}
									/>
									All
								</label>
							</div>
							<div className="space-y-1">
								{poolItems.map((item) => (
									<div
										key={item.key}
										className="flex items-center gap-3 px-3 py-2 rounded-xl"
										style={{ background: "var(--color-surface-2)" }}
									>
										<input
											type="checkbox"
											checked={picked.has(selectionKey(item))}
											onChange={() => {}}
											onClick={(e) => toggle(item, e.shiftKey)}
											aria-label={`Select ${item.label}`}
											className="w-5 h-5 shrink-0"
										/>
										<button
											type="button"
											onClick={() =>
												setSelected({ pool: item.pool, key: item.key })
											}
											className="flex-1 min-w-0 py-1 text-left"
										>
											<div
												className={
													item.isThai ? "thai text-lg" : "font-semibold"
												}
											>
												{item.isThai
													? withDottedCircles(item.label)
													: item.label}
											</div>
											{item.sub && (
												<div
													className="text-xs truncate"
													style={{ color: "var(--color-text-muted)" }}
												>
													{item.sub}
												</div>
											)}
										</button>
										{isDueView && (
											<StageBadge
												stage={representativeStage(item.cards).name}
											/>
										)}
									</div>
								))}
							</div>
						</div>
					);
				})}

			{!selectedItem && pickedCount > 0 && (
				<div
					className="sticky bottom-20 md:bottom-4 z-40 rounded-xl border p-3 space-y-2 shadow-lg"
					style={{
						background: "var(--color-surface)",
						borderColor: "var(--color-border)",
					}}
				>
					<div className="flex items-center justify-between text-sm">
						<span className="font-semibold">{pickedCount} selected</span>
						<button
							type="button"
							onClick={() => setPicked(new Set())}
							className="hover:underline"
							style={{ color: "var(--color-primary)" }}
						>
							Clear
						</button>
					</div>
					<div className="flex flex-wrap gap-2">
						<span
							className="text-xs self-center"
							style={{ color: "var(--color-text-muted)" }}
						>
							Move to
						</span>
						{STAGE_ORDER.map((name) => (
							<button
								key={name}
								type="button"
								onClick={() => setPendingStage(STAGES_BY_NAME[name])}
								className="px-3 py-1.5 rounded-full text-xs font-semibold text-white"
								style={{ background: STAGE_COLORS[name] }}
							>
								{name}
							</button>
						))}
					</div>
				</div>
			)}

			<ConfirmDialog
				open={pendingStage !== null}
				onOpenChange={(open) => {
					if (!open) setPendingStage(null);
				}}
				title={`Move ${pickedCount} item${pickedCount === 1 ? "" : "s"} to ${pendingStage?.name ?? ""}?`}
				description={
					pendingStage?.isBurned
						? "Burned items are never reviewed again. Every card of each selected item is moved."
						: "Every card of each selected item is moved to this stage and rescheduled from now."
				}
				confirmLabel={`Move to ${pendingStage?.name ?? ""}`}
				isDestructive={pendingStage?.isBurned ?? false}
				onConfirm={() => pendingStage && applyStage(pendingStage)}
			/>

			{selectedItem && (
				<div
					className="border rounded-xl p-4 space-y-4"
					style={{ borderColor: "var(--color-border)" }}
				>
					<div>
						<div
							className={
								selectedItem.isThai ? "thai text-3xl" : "text-xl font-bold"
							}
						>
							{selectedItem.isThai
								? withDottedCircles(selectedItem.label)
								: selectedItem.label}
						</div>
						{selectedItem.sub && (
							<div
								className="text-sm mt-1"
								style={{ color: "var(--color-text-muted)" }}
							>
								{selectedItem.sub}
							</div>
						)}
						<div
							className="text-xs mt-1"
							style={{ color: "var(--color-text-muted)" }}
						>
							{POOL_TITLES[selectedItem.pool]}
						</div>
						{/* The item's stage now, which an override may have moved off this list. */}
						<StageBadge
							className="mt-2"
							stage={representativeStage(selectedItem.cards).name}
						/>
					</div>
					<button
						type="button"
						onClick={() => setOverrideOpen(true)}
						className="w-full py-2 px-4 rounded-lg text-sm font-medium transition-colors"
						style={{
							background:
								"color-mix(in srgb, var(--color-primary) 12%, var(--color-surface))",
							color: "var(--color-primary)",
							border:
								"1px solid color-mix(in srgb, var(--color-primary) 30%, transparent)",
						}}
					>
						Override Stage
					</button>
					<StageOverrideSheet
						open={overrideOpen}
						onClose={() => setOverrideOpen(false)}
						itemLabel={selectedItem.label}
						cards={overrideCards}
						onOverride={(id, pool, newStage) => {
							items.overrideCardStage(id, pool, newStage);
							drill.endIfBurned(itemKeyOfCardId(id));
							refresh();
						}}
						onSchedule={(id, pool, minutes) => {
							items.scheduleCard(id, pool, minutes);
							refresh();
						}}
					/>
				</div>
			)}
		</div>
	);
}
