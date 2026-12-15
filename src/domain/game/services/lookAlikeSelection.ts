import type {
	LookAlikeChallengeDirection,
	LookAlikeGameItem,
	LookAlikeOption,
	RandomSource,
} from "../types";
import { type LookAlikeWord, lookAlikeDistance } from "./lookAlike";
import { sampleWithoutReplacement } from "./sampling";

/** Four words side by side at most; more is a longer question, not a harder one. */
const MAX_OPTIONS = 4;

interface Candidate {
	readonly target: LookAlikeWord;
	/** Closest first, already distinct from the target in Thai and meaning. */
	readonly neighbours: readonly { word: LookAlikeWord; distance: number }[];
}

/**
 * Builds a round of look-alike questions from the words the learner has
 * learned. Every learned word that has at least one look-alike with a
 * different meaning can be asked once; the round is a random sample of
 * those, so a round never repeats a target.
 *
 * Like `selectMinimalPairRound`, the options are drawn *after* the sample,
 * so a word that is never drawn consumes no randomness and adding a word
 * to the vocabulary does not re-roll the rest of the round.
 *
 * Words that differ only in tone are look-alikes here too (their sound
 * keys are equal, distance 0): learning to tell them apart on the page is
 * the same skill, and the tone-pairs mode covers hearing the tone.
 */
export function selectLookAlikeRound(
	words: readonly LookAlikeWord[],
	count: number,
	rng: RandomSource = Math.random,
): LookAlikeGameItem[] {
	const candidates = candidatesOf(words);
	return sampleWithoutReplacement(candidates, count, { rng }).map((candidate) =>
		ask(candidate, rng),
	);
}

function candidatesOf(words: readonly LookAlikeWord[]): Candidate[] {
	const candidates: Candidate[] = [];
	for (const target of words) {
		const neighbours: { word: LookAlikeWord; distance: number }[] = [];
		for (const other of words) {
			if (other.thaiWord === target.thaiWord) continue;
			if (other.englishMeaning === target.englishMeaning) continue;
			const distance = lookAlikeDistance(target.key, other.key);
			if (distance !== null) neighbours.push({ word: other, distance });
		}
		if (neighbours.length > 0) candidates.push({ target, neighbours });
	}
	return candidates;
}

function ask(candidate: Candidate, rng: RandomSource): LookAlikeGameItem {
	const { target } = candidate;
	const options = optionsFor(candidate, rng);
	const directions: LookAlikeChallengeDirection[] = ["meaningToThai"];
	if (target.audioUrl) directions.push("audioToThai");
	if (options.length >= 3) directions.push("matchMeanings");
	const direction = sampleWithoutReplacement(directions, 1, {
		rng,
	})[0] as LookAlikeChallengeDirection;

	return {
		kind: "lookAlike",
		challengeDirection: direction,
		thaiWord: target.thaiWord,
		romanization: target.romanization,
		englishMeaning: target.englishMeaning,
		audioUrl: target.audioUrl,
		options,
	};
}

/**
 * The target and up to three look-alikes. Closest first, so the hardest
 * contrasts are the ones asked, but with ties shuffled so a word is not
 * always asked against the same neighbours. Meanings are pairwise distinct
 * so the answer is unambiguous when read as English.
 */
function optionsFor(
	candidate: Candidate,
	rng: RandomSource,
): LookAlikeOption[] {
	const shuffled = sampleWithoutReplacement(
		candidate.neighbours,
		candidate.neighbours.length,
		{ rng },
	);
	const ordered = [...shuffled].sort((a, b) => a.distance - b.distance);

	const chosen: LookAlikeWord[] = [candidate.target];
	const meanings = new Set([candidate.target.englishMeaning]);
	for (const { word } of ordered) {
		if (chosen.length >= MAX_OPTIONS) break;
		if (meanings.has(word.englishMeaning)) continue;
		meanings.add(word.englishMeaning);
		chosen.push(word);
	}

	return sampleWithoutReplacement(chosen, chosen.length, { rng }).map(
		({ thaiWord, romanization, englishMeaning, audioUrl }) => ({
			thaiWord,
			romanization,
			englishMeaning,
			audioUrl,
		}),
	);
}
