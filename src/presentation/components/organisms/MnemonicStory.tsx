import { useMemo, useState } from "react";
import {
	consonantNarrationFor,
	consonantSceneFor,
} from "../../../domain/script/data/consonantScenes";
import {
	markRuleId,
	ruleLabel,
	sceneStory,
	TONE_SCENES,
	toneNarrationFor,
} from "../../../domain/script/data/memoryPalace";
import {
	type Story,
	storyForConsonant,
	storyForToneRule,
	storyForVowel,
} from "../../../domain/script/data/slideTags";
import { toneMarkRules } from "../../../domain/script/data/symbols";
import { useClipSequence } from "../../hooks/useClipSequence";
import { StoryViewer } from "./StoryViewer";

/** The item whose story is wanted, as the Items page knows it. */
export type StorySubject =
	| { kind: "consonant"; character: string; audioUrl?: string }
	| { kind: "vowel"; character: string }
	| { kind: "toneMark"; name: string }
	| { kind: "toneRule"; id: string };

interface Telling {
	readonly key: string;
	/** The story written out, where one is shipped as prose. */
	readonly text?: string;
	readonly clips: readonly string[];
	readonly lessonStories: ReadonlyArray<{ label: string; story: Story }>;
}

/** `[pause]` and its kin are instructions to the voice, not words. */
const spoken = (narration: string) =>
	narration
		.replace(/\[[^\]]*\]/g, "")
		.replace(/\s+/g, " ")
		.trim();

/** A rule id as the palace names it, from a `ToneRuleSummary` id. */
function palaceRuleId(summaryId: string): string {
	const [kind, rest = ""] = summaryId.split(":");
	if (kind !== "tone-mark-rule") return rest;
	const mark = toneMarkRules.find(
		(r) => `${r.toneMarkName}-${r.consonantClass}` === rest,
	);
	return mark ? markRuleId(mark.consonantClass, mark.toneMarkName) : rest;
}

function lessonStory(label: string, story: Story | undefined) {
	return story ? [{ label, story }] : [];
}

function tellingFor(subject: StorySubject): Telling | null {
	const base = import.meta.env.BASE_URL;
	switch (subject.kind) {
		case "consonant": {
			const scene = consonantSceneFor(subject.character);
			if (!scene) return null;
			const narration = consonantNarrationFor(subject.character);
			return {
				key: scene.id,
				text: spoken(scene.narration),
				clips: [
					...(subject.audioUrl ? [subject.audioUrl] : []),
					...(narration ? [`${base}${narration}`] : []),
				],
				lessonStories: lessonStory(
					"Read and watch it in its lesson",
					storyForConsonant(subject.character),
				),
			};
		}
		case "vowel": {
			const story = storyForVowel(subject.character);
			return story
				? {
						key: story.tag,
						clips: [],
						lessonStories: lessonStory("Read and hear its story", story),
					}
				: null;
		}
		case "toneMark": {
			const lessonStories = toneMarkRules
				.filter((r) => r.toneMarkName === subject.name)
				.flatMap((r) => {
					const id = markRuleId(r.consonantClass, r.toneMarkName);
					return lessonStory(ruleLabel(id), storyForToneRule(id));
				});
			return lessonStories.length > 0
				? { key: subject.name, clips: [], lessonStories }
				: null;
		}
		case "toneRule": {
			const id = palaceRuleId(subject.id);
			const scene = TONE_SCENES.find((s) => s.covers.includes(id));
			const lessonStories = lessonStory(
				"Read and watch it in its lesson",
				storyForToneRule(id),
			);
			if (!scene && lessonStories.length === 0) return null;
			return {
				key: id,
				text: scene ? sceneStory(scene) : undefined,
				clips: scene ? [`${base}${toneNarrationFor(scene.id)}`] : [],
				lessonStories,
			};
		}
	}
}

function TellingPanel({ telling }: { telling: Telling }) {
	const clips = useMemo(() => telling.clips, [telling]);
	const { playing, play, stop } = useClipSequence(clips);
	const [open, setOpen] = useState<{ label: string; story: Story } | null>(
		null,
	);
	const buttonStyle = {
		background:
			"color-mix(in srgb, var(--color-accent) 14%, var(--color-surface))",
		color: "var(--color-accent)",
		border:
			"1px solid color-mix(in srgb, var(--color-accent) 35%, transparent)",
	};

	return (
		<section className="mt-4 space-y-2" aria-label="Mnemonic story">
			<h3 className="text-sm font-semibold">Mnemonic story</h3>
			{clips.length > 0 && (
				<button
					type="button"
					onClick={playing ? stop : play}
					className="w-full py-2.5 px-4 rounded-lg text-sm font-medium"
					style={buttonStyle}
				>
					{playing ? "■ Stop" : "▶ Listen to the story"}
				</button>
			)}
			{telling.text && (
				<p className="text-sm leading-relaxed">{telling.text}</p>
			)}
			{telling.lessonStories.map(({ label, story }) => (
				<button
					key={`${story.deckPath}#${story.tag}`}
					type="button"
					onClick={() => {
						stop();
						setOpen({ label, story });
					}}
					className="w-full py-2.5 px-4 rounded-lg text-sm font-medium text-left"
					style={buttonStyle}
				>
					{label} &rarr;
				</button>
			))}
			<StoryViewer
				story={open?.story ?? null}
				title={open?.label ?? ""}
				onClose={() => setOpen(null)}
			/>
		</section>
	);
}

/** Everything the app can tell about how to remember one item. */
export function MnemonicStory({ subject }: { subject: StorySubject }) {
	const identity = JSON.stringify(subject);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `identity` is `subject` by value
	const telling = useMemo(() => tellingFor(subject), [identity]);
	// Keyed so paging to the next item stops the previous one's voice.
	return telling ? <TellingPanel key={telling.key} telling={telling} /> : null;
}
