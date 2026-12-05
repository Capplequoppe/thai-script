import { useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/presentation/components/ui/button";
import { videoLessonPositions } from "../../domain/script/data/videoLibrary";
import {
	MAX_REVIEW_BATCH_SIZE,
	MIN_REVIEW_BATCH_SIZE,
} from "../../domain/session/ReviewBatchSize";
import {
	clearConversationBackendUrl,
	getConversationBackendToken,
	getConversationBackendUrl,
	getConversationBackendUrlOverride,
	setConversationBackendToken,
	setConversationBackendUrl,
} from "../../infrastructure/conversation/ConversationBackendSettings";
import {
	getLessonFormat,
	setLessonFormat,
} from "../../infrastructure/settings/LessonFormatSettings";
import { clearOrientationSeen } from "../../infrastructure/settings/OrientationSettings";
import { ConfirmDialog } from "../components/molecules/ConfirmDialog";
import { useApp } from "../hooks/useApp";
import { downloadProgress } from "../utils/downloadProgress";

const MIN_APPRENTICE_LIMIT = 1;
const MAX_APPRENTICE_LIMIT = 500;

function parseLimit(value: string): number | null {
	if (!/^\d+$/.test(value.trim())) return null;
	const n = Number(value);
	if (n < MIN_APPRENTICE_LIMIT || n > MAX_APPRENTICE_LIMIT) return null;
	return n;
}

function parseBatchSize(value: string): number | null {
	if (!/^\d+$/.test(value.trim())) return null;
	const n = Number(value);
	if (n < MIN_REVIEW_BATCH_SIZE || n > MAX_REVIEW_BATCH_SIZE) return null;
	return n;
}

/**
 * Loose on purpose: this only guards against an obviously-wrong value
 * (empty, or missing a scheme) before it's saved — the real test of
 * whether it's *right* is whether the conversation backend answers, which
 * `ConversationPracticePage` already reports.
 */
function isPlausibleBackendUrl(value: string): boolean {
	return /^https?:\/\/.+/.test(value.trim());
}

export function SettingsPage() {
	const { data, mnemonics, refresh } = useApp();
	const navigate = useNavigate();
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [lessonFormat, setLessonFormatState] = useState(getLessonFormat);
	const [importStatus, setImportStatus] = useState<{
		type: "success" | "error";
		message: string;
	} | null>(null);
	const [resetOpen, setResetOpen] = useState(false);

	const initialLimits = data.getApprenticeLimits();
	const [generalLimit, setGeneralLimit] = useState(
		String(initialLimits.general),
	);
	const [scriptLimit, setScriptLimit] = useState(String(initialLimits.script));
	const [sentenceLimit, setSentenceLimit] = useState(
		String(initialLimits.sentence),
	);
	const [limitsStatus, setLimitsStatus] = useState<{
		type: "success" | "error";
		message: string;
	} | null>(null);

	const [batchSize, setBatchSize] = useState(() =>
		String(data.getReviewBatchSize()),
	);
	const [batchStatus, setBatchStatus] = useState<{
		type: "success" | "error";
		message: string;
	} | null>(null);

	// The raw override (or "" when automatic) — never the resolved value,
	// so an unmodified Save can't silently freeze today's automatic
	// address in as an explicit one (see
	// `getConversationBackendUrlOverride`'s own doc comment).
	const [backendUrl, setBackendUrl] = useState(
		getConversationBackendUrlOverride() ?? "",
	);
	const [backendToken, setBackendToken] = useState(
		getConversationBackendToken(),
	);
	const [backendUrlStatus, setBackendUrlStatus] = useState<{
		type: "success" | "error";
		message: string;
	} | null>(null);

	function handleSaveBackendSettings() {
		const trimmed = backendUrl.trim();
		if (trimmed.length > 0 && !isPlausibleBackendUrl(trimmed)) {
			setBackendUrlStatus({
				type: "error",
				message: "Enter a full address, e.g. http://192.168.1.23:8000.",
			});
			return;
		}
		setConversationBackendUrl(trimmed);
		setConversationBackendToken(backendToken);
		setBackendUrl(getConversationBackendUrlOverride() ?? "");
		setBackendToken(getConversationBackendToken());
		setBackendUrlStatus({
			type: "success",
			message:
				trimmed.length > 0
					? "Backend settings saved."
					: "Backend settings saved — using the automatic address.",
		});
	}

	function handleResetBackendUrl() {
		clearConversationBackendUrl();
		setBackendUrl(getConversationBackendUrlOverride() ?? "");
		setBackendUrlStatus({
			type: "success",
			message: "Backend address reset to automatic.",
		});
	}

	function handleSaveLimits() {
		const general = parseLimit(generalLimit);
		const script = parseLimit(scriptLimit);
		const sentence = parseLimit(sentenceLimit);

		if (general === null || script === null || sentence === null) {
			setLimitsStatus({
				type: "error",
				message: `Each limit must be a whole number between ${MIN_APPRENTICE_LIMIT} and ${MAX_APPRENTICE_LIMIT}.`,
			});
			return;
		}

		data.setApprenticeLimits({ general, script, sentence });
		refresh();
		setLimitsStatus({ type: "success", message: "Learning pace saved." });
	}

	function handleSaveBatchSize() {
		const size = parseBatchSize(batchSize);
		if (size === null) {
			setBatchStatus({
				type: "error",
				message: `Enter a whole number between ${MIN_REVIEW_BATCH_SIZE} and ${MAX_REVIEW_BATCH_SIZE}.`,
			});
			return;
		}

		data.setReviewBatchSize(size);
		refresh();
		setBatchStatus({
			type: "success",
			message: `Review sessions will run ${size} cards at a time.`,
		});
	}

	function handleExport() {
		downloadProgress(data.exportData());
	}

	function handleImport() {
		const file = fileInputRef.current?.files?.[0];
		if (!file) return;

		const reader = new FileReader();
		reader.onload = (e) => {
			try {
				const json = e.target?.result as string;
				data.importData(json);
				refresh();
				setImportStatus({
					type: "success",
					message: "Progress imported and merged successfully.",
				});
				if (fileInputRef.current) fileInputRef.current.value = "";
			} catch {
				setImportStatus({
					type: "error",
					message: "Invalid file. Please select a valid progress file.",
				});
			}
		};
		reader.readAsText(file);
	}

	return (
		<div className="space-y-8 py-4">
			<h1 className="text-2xl font-bold">Settings</h1>

			{/* Lesson format */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Lesson Material
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					{`Videos exist for lessons ${videoLessonPositions()}; every other lesson uses the new format whichever you pick. `}
					{lessonFormat === "deck"
						? "Using the new in-house lessons: own illustrations, mnemonics staged by consonant class, and a question before each reveal. Beta — switch back any time."
						: "Using the original video lessons. The new in-house lessons are available as a beta."}
				</p>
				<Button
					type="button"
					onClick={() => {
						const next = lessonFormat === "deck" ? "video" : "deck";
						setLessonFormat(next);
						setLessonFormatState(next);
					}}
				>
					{lessonFormat === "deck"
						? "Switch back to video lessons"
						: "Try the new lessons (beta)"}
				</Button>
				<Button
					type="button"
					variant="link"
					onClick={() => navigate("/videos")}
				>
					Watch any of the original videos
				</Button>
			</section>

			{/* Own mnemonics */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					My Mnemonics
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					{mnemonics.count()} written. They are part of your progress backup;
					this exports them on their own.
				</p>
				<Button
					type="button"
					disabled={mnemonics.count() === 0}
					onClick={() =>
						downloadProgress(mnemonics.exportJson(), "thai-mnemonics")
					}
				>
					Export my mnemonics
				</Button>
			</section>

			{/* Coming back */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Coming Back After a Break
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					Spread a pile of overdue reviews into daily doses, or revisit lessons
					you have forgotten.
				</p>
				<Button type="button" onClick={() => navigate("/recovery")}>
					Plan a comeback
				</Button>
			</section>

			{/* Export */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Export Progress
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					Download your learning progress as a JSON file.
				</p>
				<Button type="button" onClick={handleExport}>
					Download Progress
				</Button>
			</section>

			{/* Import */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Import Progress
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					Import a progress file. Your existing progress will be merged with the
					imported data.
				</p>
				<div className="flex gap-2 items-center">
					<input
						ref={fileInputRef}
						type="file"
						accept=".json"
						className="text-sm file:mr-2 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium"
						style={{ color: "var(--color-text-muted)" }}
					/>
					<Button type="button" variant="secondary" onClick={handleImport}>
						Import
					</Button>
				</div>
				{importStatus && (
					<p
						className="text-sm"
						style={{
							color:
								importStatus.type === "success"
									? "var(--color-master)"
									: "var(--color-danger)",
						}}
					>
						{importStatus.message}
					</p>
				)}
			</section>

			{/* Review Sessions */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Review Sessions
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					How many cards one round of review runs before it wraps up. Applies to
					script, vocabulary, grammar and sentence reviews alike. A big backlog
					is then a run of short rounds you can stop between, rather than one
					session you have to find an hour for &mdash; when a round ends,
					whatever is still due is waiting on the same button.
				</p>
				<div className="grid grid-cols-1 gap-3 max-w-xs">
					<label
						htmlFor="review-batch-size"
						className="text-sm flex flex-col gap-1"
					>
						Cards per round
						<input
							id="review-batch-size"
							type="number"
							min={MIN_REVIEW_BATCH_SIZE}
							max={MAX_REVIEW_BATCH_SIZE}
							value={batchSize}
							onChange={(e) => setBatchSize(e.target.value)}
							className="rounded-md border px-3 py-2 text-sm"
							style={{ borderColor: "var(--color-border)" }}
						/>
					</label>
				</div>
				<Button type="button" onClick={handleSaveBatchSize}>
					Save Review Sessions
				</Button>
				{batchStatus && (
					<p
						className="text-sm"
						style={{
							color:
								batchStatus.type === "success"
									? "var(--color-master)"
									: "var(--color-danger)",
						}}
					>
						{batchStatus.message}
					</p>
				)}
			</section>

			{/* Learning Pace */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Learning Pace
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					Adjust how many items you can have in progress at once for each
					content type.
				</p>
				<div className="grid grid-cols-1 gap-3 max-w-xs">
					<label
						htmlFor="apprentice-limit-general"
						className="text-sm flex flex-col gap-1"
					>
						Vocabulary &amp; Grammar
						<input
							id="apprentice-limit-general"
							type="number"
							min={MIN_APPRENTICE_LIMIT}
							max={MAX_APPRENTICE_LIMIT}
							value={generalLimit}
							onChange={(e) => setGeneralLimit(e.target.value)}
							className="rounded-md border px-3 py-2 text-sm"
							style={{ borderColor: "var(--color-border)" }}
						/>
					</label>
					<label
						htmlFor="apprentice-limit-script"
						className="text-sm flex flex-col gap-1"
					>
						Script
						<input
							id="apprentice-limit-script"
							type="number"
							min={MIN_APPRENTICE_LIMIT}
							max={MAX_APPRENTICE_LIMIT}
							value={scriptLimit}
							onChange={(e) => setScriptLimit(e.target.value)}
							className="rounded-md border px-3 py-2 text-sm"
							style={{ borderColor: "var(--color-border)" }}
						/>
					</label>
					<label
						htmlFor="apprentice-limit-sentence"
						className="text-sm flex flex-col gap-1"
					>
						Sentences
						<input
							id="apprentice-limit-sentence"
							type="number"
							min={MIN_APPRENTICE_LIMIT}
							max={MAX_APPRENTICE_LIMIT}
							value={sentenceLimit}
							onChange={(e) => setSentenceLimit(e.target.value)}
							className="rounded-md border px-3 py-2 text-sm"
							style={{ borderColor: "var(--color-border)" }}
						/>
					</label>
				</div>
				<Button type="button" onClick={handleSaveLimits}>
					Save Learning Pace
				</Button>
				{limitsStatus && (
					<p
						className="text-sm"
						style={{
							color:
								limitsStatus.type === "success"
									? "var(--color-master)"
									: "var(--color-danger)",
						}}
					>
						{limitsStatus.message}
					</p>
				)}
			</section>

			{/* Conversation Practice */}
			<section className="space-y-2">
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-text-muted)" }}
				>
					Conversation Backend
				</h2>
				<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
					Where this device looks for the conversation-practice backend. Empty
					means automatic — this deployment's own current address, kept up to
					date by the backend machine — which is right for most phones. Set an
					address only to reach a specific backend directly (e.g. a PC on the
					same LAN); "Reset Address to Automatic" below clears an override.
				</p>
				<div className="grid grid-cols-1 gap-3 max-w-xs">
					<label
						htmlFor="conversation-backend-url"
						className="text-sm flex flex-col gap-1"
					>
						Backend address
						<input
							id="conversation-backend-url"
							type="text"
							inputMode="url"
							placeholder={`automatic (currently ${getConversationBackendUrl()})`}
							value={backendUrl}
							onChange={(e) => setBackendUrl(e.target.value)}
							className="rounded-md border px-3 py-2 text-sm"
							style={{ borderColor: "var(--color-border)" }}
						/>
					</label>
					<label
						htmlFor="conversation-backend-token"
						className="text-sm flex flex-col gap-1"
					>
						Auth token (only if the backend requires one)
						<input
							id="conversation-backend-token"
							type="password"
							autoComplete="off"
							placeholder="leave blank on a trusted LAN"
							value={backendToken}
							onChange={(e) => setBackendToken(e.target.value)}
							className="rounded-md border px-3 py-2 text-sm"
							style={{ borderColor: "var(--color-border)" }}
						/>
					</label>
				</div>
				<p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
					A LAN address needs no token — the network itself is the trust
					boundary. A backend reachable over the internet (e.g. through a
					Cloudflare Tunnel) has no authentication unless you set
					CONVERSATION_BACKEND_TOKEN when starting it, in which case the same
					value goes here (see backend/README.md).
				</p>
				<div className="flex gap-2">
					<Button type="button" onClick={handleSaveBackendSettings}>
						Save Backend Settings
					</Button>
					<Button
						type="button"
						variant="secondary"
						onClick={handleResetBackendUrl}
					>
						Reset Address to Automatic
					</Button>
				</div>
				{backendUrlStatus && (
					<p
						className="text-sm"
						style={{
							color:
								backendUrlStatus.type === "success"
									? "var(--color-master)"
									: "var(--color-danger)",
						}}
					>
						{backendUrlStatus.message}
					</p>
				)}
			</section>

			{/* Danger Zone */}
			<section
				className="space-y-2 pt-4 border-t"
				style={{ borderColor: "var(--color-border)" }}
			>
				<h2
					className="text-sm font-semibold"
					style={{ color: "var(--color-danger)" }}
				>
					Danger Zone
				</h2>
				<Button
					type="button"
					variant="destructive"
					size="sm"
					onClick={() => setResetOpen(true)}
				>
					Reset All Progress
				</Button>
			</section>
			<ConfirmDialog
				open={resetOpen}
				onOpenChange={setResetOpen}
				title="Reset All Progress"
				description="This will erase all progress. This action cannot be undone."
				confirmLabel="Reset"
				isDestructive
				onConfirm={() => {
					data.reset();
					// Its own key, so the state repository's reset does not reach it.
					// Somebody starting the journey again should meet the
					// orientation again rather than be silently skipped past the
					// part that explains how any of this works.
					clearOrientationSeen();
					refresh();
					navigate("/");
				}}
			/>
		</div>
	);
}
