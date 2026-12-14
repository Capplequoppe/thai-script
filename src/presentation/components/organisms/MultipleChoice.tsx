import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { orderChoices } from "../../../domain/shared/choiceOrder";
import { useResetOnCardChange } from "../../hooks/useResetOnCardChange";
import { classColor } from "../../utils/consonantClassColor";
import { PlayAudioButton } from "../atoms/PlayAudioButton";
import { ThaiCharDisplay } from "../atoms/ThaiCharDisplay";
import { AnswerOptionButton } from "../molecules/AnswerOptionButton";
import { MnemonicBlock } from "../molecules/MnemonicBlock";
import { MyMnemonicNote } from "./ItemTools";

function ThaiWordDisplay({
	word,
	audioUrl,
}: {
	word: string;
	audioUrl?: string;
}) {
	const rowRef = useRef<HTMLDivElement>(null);
	const textRef = useRef<HTMLSpanElement>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: word is not read inside the effect but triggers re-measurement when the displayed word changes
	useLayoutEffect(() => {
		const row = rowRef.current;
		const text = textRef.current;
		if (!row || !text) return;
		// Reset to max then shrink until row no longer overflows its bounds
		let px = 112; // 7rem at 16px base
		text.style.fontSize = `${px}px`;
		while (px > 20 && row.scrollWidth > row.clientWidth) {
			px -= 2;
			text.style.fontSize = `${px}px`;
		}
	}, [word]);

	return (
		<div
			ref={rowRef}
			className="flex items-center justify-center gap-3 overflow-hidden px-4"
		>
			<span
				ref={textRef}
				className="thai font-normal whitespace-nowrap"
				style={{ fontSize: "7rem", lineHeight: 1.15 }}
			>
				{word}
			</span>
			{audioUrl && (
				<PlayAudioButton audioUrl={audioUrl} className="w-10 h-10 shrink-0" />
			)}
		</div>
	);
}

interface QuizCardView {
	id: string;
	question: string;
	correctAnswer: string;
	choices: readonly string[];
	audioUrl?: string;
}

interface Props {
	card: QuizCardView;
	onAnswer: (correct: boolean) => void;
	mnemonicExpanded?: boolean;
}

export function MultipleChoice({
	card,
	onAnswer,
	mnemonicExpanded = false,
}: Props) {
	const [selected, setSelected] = useState<string | null>(null);
	const [revealed, setRevealed] = useState(false);

	const cardProperty =
		"property" in card ? (card as Record<string, unknown>).property : null;
	// Both are "hear it, then pick the meaning" cards — vocab/symbol's own
	// audioRecognition property and a sentence's listeningComprehension
	// property (which has no symbolCharacter/promptWord of its own for the
	// boxes below to key off, so without this it would fall through to no
	// audio at all).
	const playsAudioUpfront =
		cardProperty === "audioRecognition" ||
		cardProperty === "listeningComprehension";
	const hideAudioHint =
		cardProperty === "recognition" || cardProperty === "initialSound";
	const symbolChar =
		"symbolCharacter" in card
			? ((card as Record<string, unknown>).symbolCharacter as string)
			: "";
	const symbolClass =
		"consonantClass" in card
			? ((card as Record<string, unknown>).consonantClass as string | undefined)
			: undefined;
	const promptWord =
		"promptWord" in card
			? ((card as Record<string, unknown>).promptWord as string)
			: "";
	const mnemonic =
		"mnemonic" in card
			? ((card as Record<string, unknown>).mnemonic as
					| string
					| null
					| undefined)
			: null;
	// Classes and tones in their natural order; other answers as generated.
	const choices = useMemo(() => orderChoices(card.choices), [card.choices]);
	const hasLongChoice = choices.some((c) => c.length > 6);

	// Answered state is cleared during render, not in an effect: an effect runs
	// after paint, and iOS Safari then shows a frame of the new card already
	// marked up with the previous answer. See `useResetOnCardChange`.
	useResetOnCardChange(card.id, () => {
		setSelected(null);
		setRevealed(false);
	});

	useEffect(() => {
		if (playsAudioUpfront && card.audioUrl) {
			new Audio(card.audioUrl).play().catch(() => {});
		}
	}, [playsAudioUpfront, card.audioUrl]);

	const handleSelect = useCallback(
		(choice: string) => {
			if (revealed) return;
			setSelected(choice);
			setRevealed(true);
			const correct = choice === card.correctAnswer;
			setTimeout(() => onAnswer(correct), correct ? 500 : 5000);
		},
		[card.correctAnswer, onAnswer, revealed],
	);

	useEffect(() => {
		const handler = (e: KeyboardEvent) => {
			if (revealed) return;
			const idx = parseInt(e.key, 10) - 1;
			const choice = choices[idx];
			if (idx >= 0 && idx < choices.length && choice !== undefined) {
				handleSelect(choice);
			}
		};
		window.addEventListener("keydown", handler);
		return () => window.removeEventListener("keydown", handler);
	}, [choices, handleSelect, revealed]);

	return (
		<div className="space-y-6">
			{playsAudioUpfront && card.audioUrl ? (
				<div className="text-center">
					<button
						type="button"
						onClick={() => {
							if (card.audioUrl) {
								new Audio(card.audioUrl).play().catch(() => {});
							}
						}}
						className="inline-flex items-center justify-center w-24 h-24 rounded-full transition-colors text-5xl"
						style={{
							background: "var(--color-surface-2)",
							color: "var(--color-primary)",
						}}
						aria-label="Replay pronunciation"
					>
						🔊
					</button>
				</div>
			) : symbolChar ? (
				<div
					className="text-center rounded-2xl py-6"
					style={{
						border: "2px solid var(--color-accent)",
						background: "var(--color-surface)",
					}}
				>
					<ThaiCharDisplay
						character={symbolChar}
						className="text-[10rem]"
						audioUrl={card.audioUrl}
						hideAudio={hideAudioHint}
						color={classColor(symbolClass)}
					/>
				</div>
			) : promptWord ? (
				<div
					className="text-center rounded-2xl py-6"
					style={{
						border: "2px solid var(--color-accent)",
						background: "var(--color-surface)",
					}}
				>
					<ThaiWordDisplay word={promptWord} audioUrl={card.audioUrl} />
				</div>
			) : null}

			<p
				className="text-center text-lg"
				style={{ color: "var(--color-text-muted)" }}
			>
				{card.question}
			</p>

			{mnemonic &&
				(mnemonicExpanded || (revealed && selected !== card.correctAnswer)) && (
					<MnemonicBlock text={mnemonic} />
				)}

			{(mnemonicExpanded || (revealed && selected !== card.correctAnswer)) && (
				<MyMnemonicNote cardId={card.id} />
			)}

			<div
				className={`grid gap-3 ${hasLongChoice ? "grid-cols-1" : "grid-cols-2"}`}
			>
				{choices.map((choice, idx) => (
					<AnswerOptionButton
						key={choice}
						choice={choice}
						index={idx}
						isRevealed={revealed}
						isSelected={selected === choice}
						isCorrect={choice === card.correctAnswer}
						onClick={() => handleSelect(choice)}
						compact={hasLongChoice}
					/>
				))}
			</div>
		</div>
	);
}
