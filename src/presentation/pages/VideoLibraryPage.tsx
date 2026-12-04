import { useState } from "react";
import { VIDEO_LIBRARY } from "../../domain/script/data/videoLibrary";

/** All the original video lessons, watchable whatever the course progress. */
export function VideoLibraryPage() {
	const [open, setOpen] = useState<number | null>(null);

	return (
		<div className="space-y-4 py-4">
			<h1 className="text-2xl font-bold">Video library</h1>
			<p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
				The original video course. Its numbering is its own and differs from the
				current lessons after number 11.
			</p>
			<ul className="space-y-2">
				{VIDEO_LIBRARY.map((video) => (
					<li
						key={video.number}
						className="rounded-xl p-3 space-y-2"
						style={{ background: "var(--color-surface-2)" }}
					>
						<button
							type="button"
							aria-expanded={open === video.number}
							onClick={() =>
								setOpen(open === video.number ? null : video.number)
							}
							className="w-full text-left text-sm font-semibold"
						>
							{video.number}. {video.title}
						</button>
						{open === video.number && (
							// biome-ignore lint/a11y/useMediaCaption: Thai pronunciation videos are self-explanatory
							<video
								src={video.url}
								title={video.title}
								className="w-full aspect-video rounded-lg bg-black"
								controls
								preload="metadata"
							/>
						)}
					</li>
				))}
			</ul>
		</div>
	);
}
