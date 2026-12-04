import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/presentation/components/ui/button";
import { Card } from "@/presentation/components/ui/card";
import { SectionHeader } from "../components/atoms/SectionHeader";
import { useApp } from "../hooks/useApp";
import { downloadProgress } from "../utils/downloadProgress";

const DOSES = [30, 50, 100] as const;

const muted = { color: "var(--color-text-muted)" };

function formatDay(iso: string): string {
	return new Date(iso).toLocaleDateString(undefined, {
		day: "numeric",
		month: "long",
	});
}

/**
 * The way back after weeks away: turn one hopeless heap of due reviews into a
 * daily dose, and revisit the teaching behind what has slipped.
 */
export function RecoveryPage() {
	const { state, recovery, data, lesson, refresh } = useApp();
	const navigate = useNavigate();
	const [perDay, setPerDay] = useState<number>(50);
	const [soften, setSoften] = useState(true);
	const [message, setMessage] = useState<string | null>(null);

	// Read on every render: starting or undoing a plan changes both.
	const d = {
		overdue: recovery.countOverdue(),
		plan: recovery.status(),
	};
	const days = Math.ceil(d.overdue / perDay);

	function handleStart() {
		try {
			const count = recovery.apply({ perDay, soften });
			setMessage(
				`${count} reviews spread over ${Math.ceil(count / perDay)} days. Today's dose is ready.`,
			);
			refresh();
		} catch (e) {
			setMessage((e as Error).message);
		}
	}

	function handleUndo() {
		const { restored, kept } = recovery.undo();
		setMessage(
			`${restored} cards put back as they were.${
				kept > 0
					? ` ${kept} you have reviewed since keep their new progress.`
					: ""
			}`,
		);
		refresh();
	}

	return (
		<div className="space-y-6 py-4">
			<h1 className="text-2xl font-bold">Coming back after a break</h1>
			<p className="text-sm" style={muted}>
				Nothing here deletes progress. It changes when cards come back, so a
				backlog becomes something you can finish each day.
			</p>

			{message && (
				<output className="block text-sm font-medium">{message}</output>
			)}

			<Card className="p-4 space-y-3">
				<SectionHeader>Comeback plan</SectionHeader>
				{d.overdue === 0 || (d.plan && d.overdue <= Math.max(...DOSES)) ? (
					<p className="text-sm" style={muted}>
						{d.overdue === 0
							? "Nothing is due right now, so there is no backlog to spread."
							: `${d.overdue} reviews are due now. Finish those and wait for the next dose.`}
					</p>
				) : (
					<>
						<p className="text-sm">
							<strong>{d.overdue}</strong> reviews are due. Script comes back
							first, then vocabulary, grammar and sentences.
						</p>
						<fieldset className="flex gap-2">
							<legend className="text-sm mb-1" style={muted}>
								Backlog cards per day
							</legend>
							{DOSES.map((dose) => (
								<Button
									key={dose}
									type="button"
									variant={dose === perDay ? "default" : "secondary"}
									aria-pressed={dose === perDay}
									onClick={() => setPerDay(dose)}
								>
									{dose}
								</Button>
							))}
						</fieldset>
						<label className="flex gap-2 items-start text-sm">
							<input
								type="checkbox"
								className="mt-1"
								checked={soften}
								onChange={(e) => setSoften(e.target.checked)}
							/>
							<span>
								Rewind long intervals to early Guru, so what you still remember
								is checked again within days (recommended)
							</span>
						</label>
						<p className="text-sm" style={muted}>
							About {days} day{days === 1 ? "" : "s"}. Cards you answer return
							on top of each day&rsquo;s dose, so hold off on new lessons until
							you are through.
						</p>
						<Button type="button" className="w-full" onClick={handleStart}>
							Start comeback plan
						</Button>
					</>
				)}
				{d.plan && (
					<div className="space-y-2">
						<p className="text-sm" style={muted}>
							{d.plan.waiting > 0
								? `${d.plan.waiting} planned cards are still waiting; the last arrive ${formatDay(d.plan.lastDose)}.`
								: "Every planned card has arrived."}
						</p>
						<Button type="button" variant="secondary" onClick={handleUndo}>
							Undo plan
						</Button>
					</div>
				)}
				<Button
					type="button"
					variant="link"
					className="px-0"
					onClick={() => downloadProgress(data.exportData())}
				>
					Download a backup of your progress
				</Button>
			</Card>

			<Card className="p-4 space-y-3">
				<SectionHeader>Refresh your memory</SectionHeader>
				<p className="text-sm" style={muted}>
					Watch a finished lesson again before reviewing its cards. Revisiting
					changes nothing in your schedule.
				</p>
				<div className="flex gap-2 flex-wrap">
					<Button
						type="button"
						variant="secondary"
						onClick={() => navigate("/items")}
					>
						Letter stories
					</Button>
					<Button
						type="button"
						variant="secondary"
						onClick={() => navigate("/palace")}
					>
						Palace map
					</Button>
					<Button
						type="button"
						variant="secondary"
						onClick={() => navigate("/videos")}
					>
						Video library
					</Button>
				</div>
				<ul className="space-y-1">
					{[...state.completedLessons]
						.sort((a, b) => a - b)
						.map((position) => (
							<li key={position}>
								<button
									type="button"
									onClick={() => navigate(`/lesson/${position}`)}
									className="w-full text-left text-sm p-2 rounded-lg"
									style={{ background: "var(--color-surface-2)" }}
								>
									Lesson {position}: {lesson.getScriptSummary(position).title}
								</button>
							</li>
						))}
				</ul>
			</Card>
		</div>
	);
}
