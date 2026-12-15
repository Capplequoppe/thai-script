import { useCallback, useEffect, useRef, useState } from "react";
import type { LookAlikeGameItem } from "../../../domain/game/types";
import type { RecallRating } from "../../../domain/shared/types";
import { useResetOnCardChange } from "../../hooks/useResetOnCardChange";
import { CORRECT_RATING, INCORRECT_RATING } from "./MinimalPairChallenge";

interface Props {
	item: LookAlikeGameItem;
	onRate: (rating: RecallRating) => void;
}

function play(url: string): void {
	new Audio(url).play().catch(() => {});
}

/**
 * One look-alike question: the Thai words the learner has most likely
 * mixed up (เข้า / ข้าว, ขึ้น / คุณ / คน), side by side, and one of them to
 * find — from its English meaning, or from its sound.
 *
 * Auto-graded like the tone-pairs challenge, and like it never touches the
 * SRS: the answer maps to `CORRECT_RATING` / `INCORRECT_RATING` and flows
 * through the ordinary round pipeline. The romanization is held back until
 * the answer is in, because it is the thing that makes the words hard to
 * tell apart; afterwards every option shows what it actually was, since the
 * contrast between the words is the lesson.
 */
export function LookAlikeChallenge({ item, onRate }: Props) {
	const [selected, setSelected] = useState<string | null>(null);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const itemId = `${item.thaiWord}:${item.challengeDirection}`;
	const isAudio = item.challengeDirection === "audioToThai";

	useResetOnCardChange(itemId, () => setSelected(null));

	// biome-ignore lint/correctness/useExhaustiveDependencies: the item's identity drives autoplay, not the url alone
	useEffect(() => {
		if (!isAudio || !item.audioUrl) return;
		const audio = new Audio(item.audioUrl);
		audioRef.current = audio;
		audio.play().catch(() => {});
		return () => {
			audioRef.current?.pause();
			audioRef.current = null;
		};
	}, [itemId]);

	const answered = selected !== null;
	const wasCorrect = selected === item.thaiWord;

	const handleContinue = useCallback(() => {
		onRate(wasCorrect ? CORRECT_RATING : INCORRECT_RATING);
	}, [onRate, wasCorrect]);

	return (
		<div className="space-y-6">
			<div
				className="rounded-xl p-4 space-y-4"
				style={{
					border: "1px solid var(--color-border)",
					background: "var(--color-surface)",
				}}
			>
				<p
					className="text-center text-lg"
					style={{ color: "var(--color-text-muted)" }}
				>
					{isAudio ? "Which word do you hear?" : "Which word means this?"}
				</p>
				{isAudio && item.audioUrl ? (
					<div className="flex justify-center py-2">
						<button
							type="button"
							onClick={() => item.audioUrl && play(item.audioUrl)}
							className="inline-flex items-center justify-center rounded-full w-16 h-16 text-3xl"
							style={{
								background: "var(--color-surface-2)",
								color: "var(--color-primary)",
							}}
							aria-label="Replay the word"
						>
							🔊
						</button>
					</div>
				) : (
					<p
						className="text-center font-bold py-2"
						style={{ color: "var(--color-text)", fontSize: "2rem" }}
					>
						{item.englishMeaning}
					</p>
				)}
			</div>

			<div className="grid grid-cols-2 gap-3">
				{item.options.map((option) => {
					const isCorrect = option.thaiWord === item.thaiWord;
					const chosen = selected === option.thaiWord;
					let background = "var(--color-surface)";
					let borderColor = "var(--color-border)";
					if (answered && isCorrect) {
						background = "var(--color-accent)";
						borderColor = "var(--color-accent)";
					} else if (answered && chosen) {
						background =
							"color-mix(in srgb, var(--color-danger) 12%, transparent)";
						borderColor = "var(--color-danger)";
					}
					return (
						<div key={option.thaiWord} className="flex flex-col gap-1">
							<button
								type="button"
								onClick={() => setSelected(option.thaiWord)}
								disabled={answered}
								className="flex flex-col items-center justify-center gap-1 px-3 py-5 rounded-xl border transition-colors min-h-[6rem]"
								style={{
									background,
									borderColor,
									color: "var(--color-text)",
								}}
							>
								<span className="thai text-4xl">{option.thaiWord}</span>
								{answered && (
									<span
										className="text-xs text-center"
										style={{ color: "var(--color-text-muted)" }}
									>
										{option.romanization} · {option.englishMeaning}
									</span>
								)}
							</button>
							{answered && option.audioUrl && (
								<button
									type="button"
									onClick={() => option.audioUrl && play(option.audioUrl)}
									className="self-center text-xl rounded-full w-10 h-10"
									style={{ background: "var(--color-surface-2)" }}
									aria-label={`Play ${option.thaiWord}`}
								>
									🔊
								</button>
							)}
						</div>
					);
				})}
			</div>

			{answered && (
				<div
					style={{ animation: "slideUp 0.25s ease-out" }}
					className="space-y-4"
				>
					<p
						className="text-center text-lg font-semibold"
						style={{
							color: wasCorrect ? "var(--color-master)" : "var(--color-danger)",
						}}
					>
						{wasCorrect ? "Correct" : "Not quite"}
					</p>
					<button
						type="button"
						onClick={handleContinue}
						className="w-full py-4 rounded-xl text-lg font-semibold transition-colors"
						style={{ background: "var(--color-primary)", color: "white" }}
					>
						Continue
					</button>
				</div>
			)}
		</div>
	);
}
