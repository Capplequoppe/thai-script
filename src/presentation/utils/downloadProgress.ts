/** Hands the learner their progress as a dated JSON file. */
export function downloadProgress(
	json: string,
	name = "thai-script-progress",
): void {
	const date = new Date().toISOString().slice(0, 10);
	const blob = new Blob([json], { type: "application/json" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `${name}-${date}.json`;
	a.click();
	URL.revokeObjectURL(url);
}
