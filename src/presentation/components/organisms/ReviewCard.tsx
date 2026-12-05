import type { SentenceCard } from "../../../domain/sentence/types";
import type { ReviewQuizCard } from "../../../domain/session/services/ReviewService";
import { ratingFromCorrectness } from "../../../domain/shared/ratingFromCorrectness";
import type { RecallRating } from "../../../domain/shared/types";
import type { VocabularyCard } from "../../../domain/vocabulary/types";
import { DrawingQuiz } from "./DrawingQuiz";
import { Flashcard } from "./Flashcard";
import { MultipleChoice } from "./MultipleChoice";
import { SentenceBuilder } from "./SentenceBuilder";
import { SentenceSelfReviewCard } from "./SentenceSelfReviewCard";
import { TonePronunciationCard } from "./TonePronunciationCard";
import { ToneQuiz } from "./ToneQuiz";
import { ToneRuleQuiz } from "./ToneRuleQuiz";

interface Props {
	quiz: ReviewQuizCard;
	onRate: (rating: RecallRating) => void;
}

/** The right quiz for a card of any pool — for sessions that mix them. */
export function ReviewCard({ quiz, onRate }: Props) {
	const { card, mode } = quiz;
	const fields = card as unknown as {
		property?: string;
		symbolCharacter?: string;
	};
	const vocab = card as unknown as VocabularyCard;
	const answer = (correct: boolean) => onRate(ratingFromCorrectness(correct));

	switch (fields.property) {
		case "spelling":
		case "spellingFromAudio":
		case "sentenceBuilding":
			return <SentenceBuilder card={card} onAnswer={answer} />;
		case "toneIdentification":
			return <ToneQuiz card={vocab} onAnswer={answer} />;
		case "toneRule":
			// A script tone-rule card shares the property name but is a plain quiz.
			if (card.pool === "vocab") {
				return <ToneRuleQuiz card={vocab} onAnswer={answer} />;
			}
			break;
		case "tonePronunciation":
			return <TonePronunciationCard card={vocab} onRate={onRate} />;
		case "readingComprehension":
		case "listeningComprehension":
			return (
				<SentenceSelfReviewCard
					card={card as unknown as SentenceCard}
					onRate={onRate}
				/>
			);
		case "selfValidation":
			return <Flashcard card={card} onRate={onRate} />;
	}

	if (mode === "multipleChoice") {
		return <MultipleChoice card={card} onAnswer={answer} />;
	}
	if (fields.property === "audioRecognition" && fields.symbolCharacter === "") {
		return <DrawingQuiz card={card} onRate={onRate} />;
	}
	return <Flashcard card={card} onRate={onRate} />;
}
