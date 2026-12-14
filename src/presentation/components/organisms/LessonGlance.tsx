import { useState } from "react";
import { Button } from "@/presentation/components/ui/button";
import type { LessonSummary } from "../../../domain/script/services/ScriptLessonService";
import { SrsStage } from "../../../domain/srs/value-objects/SrsStage";
import { ConfirmDialog } from "../molecules/ConfirmDialog";

interface Props {
	summary: LessonSummary;
	/** Marks every item of the lesson as known at this stage and moves on. */
	onSkip: (stage: SrsStage) => void;
}

function Chip({ text, hint }: { text: string; hint?: string }) {
	return (
		<span
			className="inline-flex items-baseline gap-1 rounded-lg px-2 py-1"
			style={{ background: "var(--color-surface-2)" }}
		>
			<span className="thai text-lg">{text}</span>
			{hint && (
				<span className="text-xs" style={{ color: "var(--color-text-muted)" }}>
					{hint}
				</span>
			)}
		</span>
	);
}

/**
 * What a lesson covers, at a glance, so someone who already reads Thai can
 * skip it instead of sitting through the slides and the quiz.
 */
export function LessonGlance({ summary, onSkip }: Props) {
	const [choice, setChoice] = useState<SrsStage | null>(null);

	const groups: { title: string; chips: { text: string; hint?: string }[] }[] =
		[
			{
				title: "Consonants",
				chips: summary.consonants.map((c) => ({
					text: c.character,
					hint: c.nameRomanized,
				})),
			},
			{
				title: "Vowels",
				chips: summary.vowels.map((v) => ({ text: v.character })),
			},
			{
				title: "Tone marks",
				chips: summary.toneMarks.map((t) => ({ text: t.character })),
			},
			{
				title: "Rare vowels",
				chips: summary.rareVowels.map((v) => ({ text: v.character })),
			},
			{
				title: "Numerals",
				chips: summary.numerals.map((n) => ({ text: n.character })),
			},
			{
				title: "Tone rules",
				chips: summary.toneRules.map((r, i) => ({ text: `Rule ${i + 1}` })),
			},
		].filter((g) => g.chips.length > 0);

	if (groups.length === 0) return null;

	const burn = choice?.isBurned ?? false;

	return (
		<section
			aria-label="In this lesson"
			className="rounded-xl p-4 mb-6 space-y-3"
			style={{
				background: "var(--color-surface)",
				border: "1px solid var(--color-border)",
			}}
		>
			<h2 className="text-sm font-semibold">In this lesson</h2>
			{groups.map((g) => (
				<div key={g.title} className="space-y-1">
					<div className="text-xs" style={{ color: "var(--color-text-muted)" }}>
						{g.title}
					</div>
					<div className="flex flex-wrap gap-1.5">
						{g.chips.map((c) => (
							<Chip key={`${c.text}${c.hint ?? ""}`} {...c} />
						))}
					</div>
				</div>
			))}
			<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
				Already know all of this? Skip the lesson and the next one opens.
			</p>
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					variant="secondary"
					onClick={() => setChoice(SrsStage.MASTER)}
				>
					I know these: skip as Master
				</Button>
				<Button
					type="button"
					variant="secondary"
					onClick={() => setChoice(SrsStage.BURNED)}
				>
					I know these: skip and burn
				</Button>
			</div>

			<ConfirmDialog
				open={choice !== null}
				onOpenChange={(open) => {
					if (!open) setChoice(null);
				}}
				title={
					burn ? "Skip and burn this lesson?" : "Skip this lesson as Master?"
				}
				description={
					burn
						? "Every item is marked Burned: you will never be asked about them in reviews. You can change any item's stage later under Items."
						: "Every item is marked Master: you will be asked about them again only after about two weeks. You can change any item's stage later under Items."
				}
				confirmLabel={burn ? "Skip and burn" : "Skip as Master"}
				onConfirm={() => {
					if (choice) onSkip(choice);
				}}
			/>
		</section>
	);
}
