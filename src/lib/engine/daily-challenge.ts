import type { Question, Skill } from "@/content/schema";
import { STRAND_LABEL } from "@/lib/labels";
import { addDays, type LocalDate } from "./dates";
import { startingBandFor } from "./select-session";
import type { AttemptRecord } from "./skill-state";

export type DailyChallengeRecord = {
  id: string;
  studentId: string;
  localDate: LocalDate;
  questionId: string;
  strand: string;
  difficultyBand: number;
  completed: boolean;
  isCorrect: boolean;
  bonusPoints: number;
  completedAt: Date | null;
};

export type DifficultyAdjustment = "STARTING" | "STEPPED_UP" | "EASED_DOWN" | "HELD_MAX" | "HELD_MIN";

export type DailyChallengePlan = {
  localDate: LocalDate;
  strand: string;
  strandLabel: string;
  strandEmoji: string;
  question: Question;
  targetBand: number;
  previousBand: number | null;
  adjustment: DifficultyAdjustment;
  adjustmentSummary: string;
  bonusPoints: number;
  completedRecord: DailyChallengeRecord | null;
  isCompletedToday: boolean;
};

export type ProgressPointsSummary = {
  totalPoints: number;
  regularPoints: number;
  dailyBonusPoints: number;
  dailyCompletedCount: number;
  dailyStreak: number;
};

export const REGULAR_CORRECT_POINTS = 10;
export const DAILY_BASE_BONUS_POINTS = 25;
export const DAILY_BAND_BONUS_STEP = 5;
export const DAILY_EFFORT_BONUS_POINTS = 15;

const CURATED_STRAND_ROTATION: Skill["strand"][] = [
  "LOGIC_CS",
  "OPERATIONS_ALGEBRA",
  "GEOMETRY_SPATIAL",
  "NUMBER_BASE_TEN",
  "MEASUREMENT_DATA",
  "LANGUAGE",
  "HUMANITIES",
];

export function bonusPointsForBand(band: number): number {
  const clamped = Math.min(5, Math.max(1, band));
  return DAILY_BASE_BONUS_POINTS + clamped * DAILY_BAND_BONUS_STEP;
}

export function strandEmoji(strand: string): string {
  switch (strand) {
    case "LOGIC_CS":
      return "🧠";
    case "OPERATIONS_ALGEBRA":
      return "➕";
    case "GEOMETRY_SPATIAL":
      return "📐";
    case "NUMBER_BASE_TEN":
      return "🔟";
    case "MEASUREMENT_DATA":
      return "📏";
    case "LANGUAGE":
      return "📖";
    case "HUMANITIES":
      return "🌍";
    default:
      return "✨";
  }
}

/** Matches JVM String.hashCode() so Web and Android select identical daily challenge questions. */
function javaStringHashCode(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) {
    h = (Math.imul(31, h) + value.charCodeAt(i)) | 0;
  }
  return h;
}

function epochDayOf(localDate: LocalDate): bigint {
  const [y, m, d] = localDate.split("-").map(Number);
  return BigInt(Math.floor(Date.UTC(y, m - 1, d) / 86_400_000));
}

function floorMod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

export function computeProgressSummary(
  attempts: Pick<AttemptRecord, "isCorrect">[],
  dailyChallenges: DailyChallengeRecord[],
  today: LocalDate,
): ProgressPointsSummary {
  const regularPoints = attempts.filter((a) => a.isCorrect).length * REGULAR_CORRECT_POINTS;
  const completedDailies = dailyChallenges.filter((d) => d.completed);
  const dailyBonusPoints = completedDailies.reduce((sum, d) => sum + d.bonusPoints, 0);
  const completedDates = new Set(completedDailies.map((d) => d.localDate));

  let streak = 0;
  let cursor = completedDates.has(today) ? today : addDays(today, -1);
  while (completedDates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }

  return {
    totalPoints: regularPoints + dailyBonusPoints,
    regularPoints,
    dailyBonusPoints,
    dailyCompletedCount: completedDailies.length,
    dailyStreak: streak,
  };
}

export function selectDailyChallenge(
  studentId: string,
  questions: Question[],
  skills: Skill[],
  attempts: AttemptRecord[],
  pastChallenges: DailyChallengeRecord[],
  today: LocalDate,
): DailyChallengePlan | null {
  if (questions.length === 0) return null;
  const skillByCode = new Map(skills.map((s) => [s.code, s]));
  const questionsById = new Map(questions.map((q) => [q.id, q]));

  const primaryStrand = (q: Question): Skill["strand"] | undefined => {
    for (const code of q.skills) {
      const s = skillByCode.get(code)?.strand;
      if (s) return s;
    }
    return undefined;
  };

  const questionsByStrand = new Map<string, Question[]>();
  for (const q of questions) {
    const strand = primaryStrand(q);
    if (!strand) continue;
    questionsByStrand.set(strand, [...(questionsByStrand.get(strand) ?? []), q]);
  }

  const availableStrands = CURATED_STRAND_ROTATION.filter((s) => (questionsByStrand.get(s)?.length ?? 0) > 0);
  if (availableStrands.length === 0) return null;

  const existingToday = pastChallenges.find((c) => c.localDate === today);
  if (existingToday) {
    const savedQuestion = questionsById.get(existingToday.questionId);
    if (savedQuestion) {
      const strand = existingToday.strand;
      const priorAttempts = existingToday.completedAt
        ? attempts.filter((a) => a.answeredAt.getTime() < existingToday.completedAt!.getTime())
        : attempts;
      const strandPool = questionsByStrand.get(strand) ?? [savedQuestion];
      const adj = computeDifficultyAdjustment(strand, strandPool, priorAttempts, questionsById, skillByCode);
      return {
        localDate: today,
        strand,
        strandLabel: STRAND_LABEL[strand] ?? strand,
        strandEmoji: strandEmoji(strand),
        question: savedQuestion,
        targetBand: savedQuestion.difficulty.band,
        previousBand: adj.previousBand,
        adjustment: adj.adjustment,
        adjustmentSummary: adj.summary,
        bonusPoints: bonusPointsForBand(savedQuestion.difficulty.band),
        completedRecord: existingToday,
        isCompletedToday: existingToday.completed,
      };
    }
  }

  const epochDay = epochDayOf(today);
  const strandIndex = Number(((epochDay % BigInt(availableStrands.length)) + BigInt(availableStrands.length)) % BigInt(availableStrands.length));
  const featuredStrand = availableStrands[strandIndex];
  const strandPool = questionsByStrand.get(featuredStrand) ?? [];
  if (strandPool.length === 0) return null;

  const adjustmentInfo = computeDifficultyAdjustment(featuredStrand, strandPool, attempts, questionsById, skillByCode);
  const minBandDelta = Math.min(...strandPool.map((q) => Math.abs(q.difficulty.band - adjustmentInfo.targetBand)));
  const bandMatchedPool = strandPool.filter((q) => Math.abs(q.difficulty.band - adjustmentInfo.targetBand) === minBandDelta);

  const pastDailyIds = new Set(pastChallenges.map((c) => c.questionId));
  const unpicked = bandMatchedPool.filter((q) => !pastDailyIds.has(q.id));
  const uniquePool = unpicked.length > 0 ? unpicked : bandMatchedPool;

  const lastAttemptByQuestion = new Map<string, AttemptRecord>();
  for (const a of [...attempts].sort((x, y) => x.answeredAt.getTime() - y.answeredAt.getTime())) {
    lastAttemptByQuestion.set(a.questionId, a);
  }

  const neverSeen = uniquePool.filter((q) => !lastAttemptByQuestion.has(q.id));
  const freshPool =
    neverSeen.length > 0
      ? neverSeen
      : (() => {
          const oldest = Math.min(...uniquePool.map((q) => lastAttemptByQuestion.get(q.id)?.answeredAt.getTime() ?? -Infinity));
          return uniquePool.filter((q) => (lastAttemptByQuestion.get(q.id)?.answeredAt.getTime() ?? -Infinity) <= oldest + 86_400_000);
        })();

  const scored = freshPool
    .map((q) => {
      let quality = 0;
      if (q.visual) quality += 4;
      if (q.hint) quality += 2;
      if (q.didYouKnow && q.didYouKnow.trim().length > 0) quality += 2;
      if (q.source.kind.toLowerCase() === "kangaroo" || q.source.kind.toLowerCase() === "bebras") quality += 3;
      if (q.passage) quality += 1;
      return { q, quality };
    })
    .sort((a, b) => b.quality - a.quality || a.q.id.localeCompare(b.q.id));

  if (scored.length === 0) return null;
  const bestQuality = scored[0].quality;
  const topTier = scored.filter((item) => item.quality >= bestQuality - 2).map((item) => item.q);

  const raw64 =
    epochDay * BigInt(1_103_515_245) +
    BigInt(javaStringHashCode(studentId)) * BigInt(31) +
    BigInt(javaStringHashCode(featuredStrand));
  const rawHash = Number(BigInt.asIntN(32, raw64));
  const pickedQuestion = topTier[floorMod(rawHash, topTier.length)];

  const resolvedBand = pickedQuestion.difficulty.band;
  const resolvedSummary =
    resolvedBand !== adjustmentInfo.targetBand
      ? `Level ${resolvedBand} · Adjusted for ${STRAND_LABEL[featuredStrand] ?? featuredStrand}`
      : adjustmentInfo.summary;

  return {
    localDate: today,
    strand: featuredStrand,
    strandLabel: STRAND_LABEL[featuredStrand] ?? featuredStrand,
    strandEmoji: strandEmoji(featuredStrand),
    question: pickedQuestion,
    targetBand: resolvedBand,
    previousBand: adjustmentInfo.previousBand,
    adjustment: adjustmentInfo.adjustment,
    adjustmentSummary: resolvedSummary,
    bonusPoints: bonusPointsForBand(resolvedBand),
    completedRecord: null,
    isCompletedToday: false,
  };
}

function computeDifficultyAdjustment(
  strand: string,
  strandPool: Question[],
  attempts: AttemptRecord[],
  questionsById: Map<string, Question>,
  skillByCode: Map<string, Skill>,
): { targetBand: number; previousBand: number | null; adjustment: DifficultyAdjustment; summary: string } {
  const minBand = strandPool.length > 0 ? Math.min(...strandPool.map((q) => q.difficulty.band)) : 1;
  const maxBand = strandPool.length > 0 ? Math.max(...strandPool.map((q) => q.difficulty.band)) : 5;

  let lastSameKind: AttemptRecord | null = null;
  for (const a of attempts) {
    const q = questionsById.get(a.questionId);
    if (!q || !q.skills.some((code) => skillByCode.get(code)?.strand === strand)) continue;
    if (!lastSameKind || a.answeredAt.getTime() > lastSameKind.answeredAt.getTime()) {
      lastSameKind = a;
    }
  }

  const startBase = startingBandFor(strand as Skill["strand"]);
  if (!lastSameKind) {
    const startBand = Math.min(maxBand, Math.max(minBand, startBase));
    return {
      targetBand: startBand,
      previousBand: null,
      adjustment: "STARTING",
      summary: `Level ${startBand} · Starting level`,
    };
  }

  const lastBand = questionsById.get(lastSameKind.questionId)?.difficulty.band ?? startBase;
  if (lastSameKind.isCorrect) {
    const nextBand = Math.min(maxBand, lastBand + 1);
    return nextBand > lastBand
      ? {
          targetBand: nextBand,
          previousBand: lastBand,
          adjustment: "STEPPED_UP",
          summary: `Stepped up to Level ${nextBand} from Level ${lastBand}`,
        }
      : {
          targetBand: nextBand,
          previousBand: lastBand,
          adjustment: "HELD_MAX",
          summary: `Holding strong at top Level ${nextBand}`,
        };
  }

  const nextBand = Math.max(minBand, lastBand - 1);
  return nextBand < lastBand
    ? {
        targetBand: nextBand,
        previousBand: lastBand,
        adjustment: "EASED_DOWN",
        summary: `Adjusted to Level ${nextBand} from Level ${lastBand}`,
      }
    : {
        targetBand: nextBand,
        previousBand: lastBand,
        adjustment: "HELD_MIN",
        summary: `Staying at Level ${nextBand} to practice`,
      };
}
