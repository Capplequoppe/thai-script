import { useRef, useState } from "react";
import { Button } from "@/presentation/components/ui/button";
import type { ImportResult } from "../../../domain/vocabulary/services/CustomWordService";
import {
	CUSTOM_WORDS_TEMPLATE,
	type CustomWordInput,
	normaliseWordClass,
	parseCustomWords,
	WORD_CLASSES,
	type WordProblem,
} from "../../../domain/vocabulary/services/customWordFile";
import { useApp } from "../../hooks/useApp";
import { downloadText } from "../../utils/downloadProgress";
import { ConfirmDialog } from "../molecules/ConfirmDialog";

const FIELD = "w-full rounded-lg px-3 py-2 text-sm border bg-transparent";
const FIELD_STYLE = { borderColor: "var(--color-border)" };

interface Draft {
	thai: string;
	english: string;
	romanization: string;
	wordClass: string;
	rank: string;
}
const EMPTY: Draft = {
	thai: "",
	english: "",
	romanization: "",
	wordClass: "",
	rank: "",
};

function toInput(d: Draft): CustomWordInput {
	const rank = d.rank.trim();
	return {
		thai: d.thai,
		english: d.english,
		romanization: d.romanization,
		wordClass: d.wordClass,
		rank: rank === "" ? null : Number(rank),
	};
}

function Label({
	text,
	htmlFor,
	children,
}: {
	text: string;
	htmlFor: string;
	children: React.ReactNode;
}) {
	return (
		<div className="space-y-1">
			<label
				htmlFor={htmlFor}
				className="block text-xs"
				style={{ color: "var(--color-text-muted)" }}
			>
				{text}
			</label>
			{children}
		</div>
	);
}

export function CustomWordsPanel() {
	const { customWords, drill, refresh } = useApp();
	const [draft, setDraft] = useState<Draft>(EMPTY);
	const [editing, setEditing] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [preview, setPreview] = useState<{
		words: CustomWordInput[];
		problems: WordProblem[];
	} | null>(null);
	const [result, setResult] = useState<ImportResult | null>(null);
	const [toRemove, setToRemove] = useState<string | null>(null);
	const fileRef = useRef<HTMLInputElement>(null);

	// Read on every render: `refresh` re-renders this page after each change.
	const words = customWords.list();

	function set(field: keyof Draft, value: string) {
		setDraft((d) => ({ ...d, [field]: value }));
	}

	function save() {
		const problem = editing
			? customWords.update(editing, toInput(draft))
			: customWords.add(toInput(draft));
		setError(problem);
		if (problem) return;
		setDraft(EMPTY);
		setEditing(null);
		refresh();
	}

	function startEdit(thai: string) {
		const w = words.find((x) => x.thai === thai);
		if (!w) return;
		setEditing(thai);
		setError(null);
		setDraft({
			thai: w.thai,
			english: w.english,
			romanization: w.romanization,
			wordClass: normaliseWordClass(w.wordClass),
			rank: w.rank === null ? "" : String(w.rank),
		});
	}

	function check(text: string) {
		setResult(null);
		setPreview(text.trim() ? parseCustomWords(text) : null);
	}

	function loadFile() {
		const file = fileRef.current?.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = (e) => check(String(e.target?.result ?? ""));
		reader.readAsText(file);
	}

	function runImport() {
		if (!preview) return;
		setResult(customWords.importWords(preview.words, preview.problems));
		setPreview(null);
		if (fileRef.current) fileRef.current.value = "";
		refresh();
	}

	return (
		<div className="space-y-6">
			<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
				Words for your own work or interests. They are introduced and reviewed
				like the rest of the vocabulary.
			</p>

			<section className="space-y-3">
				<h2 className="text-sm font-semibold">
					{editing ? `Edit ${editing}` : "Add a word"}
				</h2>
				<Label text="Thai" htmlFor="cw-thai">
					<input
						id="cw-thai"
						className={`${FIELD} thai text-lg`}
						style={FIELD_STYLE}
						value={draft.thai}
						disabled={editing !== null}
						onChange={(e) => set("thai", e.target.value)}
					/>
				</Label>
				<Label text="Meaning" htmlFor="cw-english">
					<input
						id="cw-english"
						className={FIELD}
						style={FIELD_STYLE}
						value={draft.english}
						onChange={(e) => set("english", e.target.value)}
					/>
				</Label>
				<Label text="Romanization (optional)" htmlFor="cw-romanization">
					<input
						id="cw-romanization"
						className={FIELD}
						style={FIELD_STYLE}
						value={draft.romanization}
						onChange={(e) => set("romanization", e.target.value)}
					/>
				</Label>
				<div className="grid grid-cols-2 gap-3">
					<Label text="Word class (optional)" htmlFor="cw-wordClass">
						<select
							id="cw-wordClass"
							className={FIELD}
							style={FIELD_STYLE}
							value={draft.wordClass}
							onChange={(e) => set("wordClass", e.target.value)}
						>
							<option value="">None</option>
							{WORD_CLASSES.map((c) => (
								<option key={c.code} value={c.code}>
									{c.label}
								</option>
							))}
						</select>
					</Label>
					<Label text="Introduce at rank (optional)" htmlFor="cw-rank">
						<input
							id="cw-rank"
							className={FIELD}
							style={FIELD_STYLE}
							inputMode="numeric"
							placeholder="as soon as readable"
							value={draft.rank}
							onChange={(e) => set("rank", e.target.value)}
						/>
					</Label>
				</div>
				<p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
					The rank is a place in the frequency list: 300 brings the word in
					around when you reach the 300th most common word. Leave it empty to
					get it as soon as you have learned its letters.
				</p>
				{error && (
					<p
						role="alert"
						className="text-sm"
						style={{ color: "var(--color-danger)" }}
					>
						{error}
					</p>
				)}
				<div className="flex gap-2">
					<Button type="button" onClick={save}>
						{editing ? "Save changes" : "Add word"}
					</Button>
					{editing && (
						<Button
							type="button"
							variant="secondary"
							onClick={() => {
								setEditing(null);
								setDraft(EMPTY);
								setError(null);
							}}
						>
							Cancel
						</Button>
					)}
				</div>
			</section>

			<section className="space-y-3">
				<h2 className="text-sm font-semibold">Import many words</h2>
				<p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
					Choose a CSV, TSV or JSON file with one word per row: Thai, meaning,
					romanization, class, rank. A first row naming the columns also works,
					as does a file exported from here. Words you already have are updated.
				</p>
				<Button
					type="button"
					variant="secondary"
					onClick={() =>
						downloadText(
							CUSTOM_WORDS_TEMPLATE,
							"thai-custom-words-template.csv",
							"text/csv",
						)
					}
				>
					Download a template
				</Button>
				<input
					ref={fileRef}
					type="file"
					accept=".csv,.tsv,.txt,.json,text/*,application/json"
					aria-label="Choose a file of words"
					onChange={loadFile}
					className="text-sm"
				/>
				{preview && (
					<div className="text-sm space-y-1">
						<p>
							{preview.words.length} ready to import
							{preview.problems.length > 0 &&
								`, ${preview.problems.length} with a problem`}
							.
						</p>
						<ProblemList problems={preview.problems} />
						<Button
							type="button"
							disabled={preview.words.length === 0}
							onClick={runImport}
						>
							Import {preview.words.length} words
						</Button>
					</div>
				)}
				{result && (
					<output className="block text-sm space-y-1">
						<p>
							Added {result.added}, updated {result.updated}
							{result.skipped.length > 0 &&
								`, skipped ${result.skipped.length}`}
							.
						</p>
						<ProblemList problems={result.skipped} />
					</output>
				)}
			</section>

			<section className="space-y-3">
				<h2 className="text-sm font-semibold">Your words ({words.length})</h2>
				<div className="flex gap-2 flex-wrap">
					<Button
						type="button"
						variant="secondary"
						disabled={words.length === 0}
						onClick={() =>
							downloadText(
								customWords.exportCsv(),
								"thai-custom-words.csv",
								"text/csv",
							)
						}
					>
						Export CSV
					</Button>
					<Button
						type="button"
						variant="secondary"
						disabled={words.length === 0}
						onClick={() =>
							downloadText(
								customWords.exportJson(),
								"thai-custom-words.json",
								"application/json",
							)
						}
					>
						Export JSON
					</Button>
				</div>
				<ul className="space-y-2">
					{words.map((w) => (
						<li
							key={w.thai}
							className="rounded-xl p-3 flex items-center gap-3"
							style={{ background: "var(--color-surface-2)" }}
						>
							<div className="flex-1 min-w-0">
								<div className="thai text-lg">{w.thai}</div>
								<div
									className="text-sm truncate"
									style={{ color: "var(--color-text-muted)" }}
								>
									{w.english}
									{w.romanization && ` · ${w.romanization}`}
									{` · ${w.rank === null ? "as soon as readable" : `rank ${w.rank}`}`}
								</div>
							</div>
							<Button
								type="button"
								variant="secondary"
								aria-label={`Edit ${w.thai}`}
								onClick={() => startEdit(w.thai)}
							>
								Edit
							</Button>
							<Button
								type="button"
								variant="secondary"
								aria-label={`Delete ${w.thai}`}
								onClick={() => setToRemove(w.thai)}
							>
								Delete
							</Button>
						</li>
					))}
				</ul>
			</section>

			<ConfirmDialog
				open={toRemove !== null}
				title={`Delete ${toRemove ?? ""}?`}
				description="The word leaves your list and its review progress is deleted. You can add it again later, as a new word."
				confirmLabel="Delete"
				isDestructive
				onOpenChange={(open) => {
					if (!open) setToRemove(null);
				}}
				onConfirm={() => {
					if (toRemove) {
						drill.unflag(`vocab:${toRemove}`);
						customWords.remove(toRemove);
					}
					refresh();
				}}
			/>
		</div>
	);
}

function ProblemList({ problems }: { problems: readonly WordProblem[] }) {
	if (problems.length === 0) return null;
	return (
		<ul
			className="text-xs space-y-0.5"
			style={{ color: "var(--color-danger)" }}
		>
			{problems.slice(0, 10).map((p) => (
				<li key={`${p.line}-${p.message}`}>
					{p.line > 0 && `Line ${p.line}: `}
					{p.message}
				</li>
			))}
			{problems.length > 10 && <li>…and {problems.length - 10} more.</li>}
		</ul>
	);
}
