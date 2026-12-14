/** Hands the learner a file made from text. */
export function downloadText(
	text: string,
	filename: string,
	type = "text/plain",
): void {
	const blob = new Blob([text], { type: `${type};charset=utf-8` });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}

/** Hands the learner their progress as a dated JSON file. */
export function downloadProgress(
	json: string,
	name = "thai-script-progress",
): void {
	const date = new Date().toISOString().slice(0, 10);
	downloadText(json, `${name}-${date}.json`, "application/json");
}
