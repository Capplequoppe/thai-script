import { lessonSequence } from "./lessonSequence";
import { lessons } from "./symbols";

/**
 * Every original video lesson, in the order the video course told them.
 *
 * The current course reuses only the first eleven; the rest were retired when
 * it was resequenced (`RETIRED_LESSONS`) but the files still ship, and a
 * learner who studied from them needs a way back.
 */
const TITLES = [
	"Maaw maa, Naaw nuu, and Long a",
	"Ngaaw nguu, Yaaw yak, Waaw waaen, and Tone Rules",
	"Gaaw gai, Daaw dek, Baaw baimai, and Long i",
	"Chaaw chaang, Saaw soo, Short a, and Short i",
	"Phaaw phaan, Faaw fan, Short u, and Long u",
	"Khaaw khwaai, Short ue, and Long ue",
	"Thaaw thahaan, Haaw nok-huuk, Short e, and Long e",
	"Raaw ruuea, Laaw ling, Short ae, and Long ae",
	"Jaaw jaan, Dtaaw dtao, Bpaaw bplaa, Short o, and Long o",
	"Ao, Ai mai-malaai, Ai mai-muuan, and Mai-yamok",
	"The Silent Letter aaw aang",
	"Khaaw khai, Chaaw ching, Short ia, and Long ia",
	"Saaw saalaa, Saaw ruuesii, Saaw suuea, Short oe, and Long oe",
	"Phaaw phueng, Faaw faa, Short uea, and Long uea",
	"The class-changing Haaw hiip, Short ua, and Long ua",
	"Phaaw samphao, Thaaw thong, Naaw neen, Yaaw ying, and sara am",
	"Tone Rules Part 1 - mai ek and mai tho",
	"Tone Rules Part 2 - mai tri and mai chattawa",
	"Thaaw thung, Thaaw thaan, Daaw chada, Dtaaw bpatak",
	"Thaaw monthoo and Thaaw phuuthao",
	"Laaw julaa and Khaaw rakhang",
	"Obsolete consonants, rare vowels, and ฌ",
	"Thai Numerals 1-3 and Low Class Mai Ek",
	"Thai Numerals 4-6, เ_ย pattern, and Low Class Mai Tho",
	"Thai Numerals 7-0 and Irregular Spellings",
] as const;

export const VIDEO_LIBRARY = TITLES.map((title, index) => ({
	number: index + 1,
	title,
	url: `/thai-script/videos/TAME_L${index + 1}_tpod101_video-h.webm`,
}));

/** The course positions that have a video, as a readable range list. */
export function videoLessonPositions(): string {
	const positions = lessonSequence
		.filter((entry) =>
			lessons.some((l) => l.number === entry.legacyNumber && l.videoUrl),
		)
		.map((entry) => entry.position);
	const ranges: Array<[number, number]> = [];
	for (const position of positions) {
		const last = ranges[ranges.length - 1];
		if (last && position === last[1] + 1) last[1] = position;
		else ranges.push([position, position]);
	}
	return ranges
		.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`))
		.join(", ");
}
