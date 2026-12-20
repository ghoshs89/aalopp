import { notFound } from "next/navigation";
import { questions, questionsById, skills, themes } from "@/content/bank";
import { Player, type PlayerDailyChallengeInfo } from "@/components/Player";
import { requireFamilyUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { computeProgressSummary, selectDailyChallenge, type DailyChallengeRecord } from "@/lib/engine/daily-challenge";
import { selectSession } from "@/lib/engine/select-session";
import { FOCUS_IXL_ID, isFocusIxlSkill } from "@/lib/focus-quest";
import { householdToday } from "@/lib/household-time";

function formatShortDate(localDate: string): string {
  const d = new Date(`${localDate}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export default async function PlayPage({ params, searchParams }: PageProps<"/play/[studentId]">) {
  await requireFamilyUser();
  const { studentId } = await params;
  const { theme: themeId, category, daily } = await searchParams;
  const student = await db.student.findUnique({ where: { id: studentId } });
  if (!student) notFound();

  const reviewed = questions.filter((q) => q.reviewStatus === "reviewed");

  // History comes from the server, so a session on any device builds on answers given on the others.
  const [history, dailyRows, { today }] = await Promise.all([
    db.attempt.findMany({ where: { studentId }, select: { questionId: true, isCorrect: true, answeredAt: true, localDate: true } }),
    db.dailyChallenge.findMany({ where: { studentId }, orderBy: { localDate: "desc" } }),
    householdToday(),
  ]);
  const attempts = history.map((a) => ({ ...a, localDate: a.localDate ?? a.answeredAt.toISOString().slice(0, 10) }));
  const dailies: DailyChallengeRecord[] = dailyRows.map((d) => ({
    id: d.id,
    studentId: d.studentId,
    localDate: d.localDate,
    questionId: d.questionId,
    strand: d.strand,
    difficultyBand: d.difficultyBand,
    completed: d.completed,
    isCorrect: d.isCorrect,
    bonusPoints: d.bonusPoints,
    completedAt: d.completedAt,
  }));
  const progress = computeProgressSummary(attempts, dailies, today);

  if (daily === "1") {
    const plan = selectDailyChallenge(student.id, reviewed, skills, attempts, dailies, today);
    const info: PlayerDailyChallengeInfo | undefined = plan
      ? {
          localDate: plan.localDate,
          dateLabel: formatShortDate(plan.localDate),
          strand: plan.strand,
          strandLabel: plan.strandLabel,
          strandEmoji: plan.strandEmoji,
          targetBand: plan.targetBand,
          adjustmentSummary: plan.adjustmentSummary,
          bonusPoints: plan.bonusPoints,
          isCompletedToday: plan.isCompletedToday,
        }
      : undefined;

    return (
      <Player
        student={{ id: student.id, name: student.name, avatar: student.avatar }}
        questions={plan ? [plan.question] : []}
        reasons={plan ? { [plan.question.id]: `Daily challenge (${plan.adjustmentSummary})` } : {}}
        seen={[...new Set(history.map((a) => a.questionId))]}
        dailyChallenge={info}
        initialPoints={progress.totalPoints}
        initialStreak={progress.dailyStreak}
      />
    );
  }

  const chosenTheme = typeof themeId === "string" ? themes.find((t) => t.id === themeId) : undefined;
  let onlySkills: Set<string> | undefined = chosenTheme ? new Set(chosenTheme.skills) : undefined;
  let pureCategory = false;

  if (!chosenTheme && typeof category === "string") {
    if (category === FOCUS_IXL_ID) {
      onlySkills = new Set(skills.filter((s) => isFocusIxlSkill(s.code)).map((s) => s.code));
      pureCategory = true;
    } else if (category.startsWith("domain:")) {
      const domain = category.slice("domain:".length);
      onlySkills = new Set(skills.filter((s) => s.domain === domain).map((s) => s.code));
      pureCategory = true;
    } else if (category.startsWith("strand:")) {
      const strand = category.slice("strand:".length);
      onlySkills = new Set(skills.filter((s) => s.strand === strand).map((s) => s.code));
      pureCategory = true;
    } else if (category.startsWith("skill:")) {
      onlySkills = new Set([category.slice("skill:".length)]);
      pureCategory = true;
    }
  }

  const plan = selectSession(reviewed, skills, attempts, today, undefined, undefined, {
    themeSkills: new Set(themes.flatMap((t) => t.skills)),
    onlySkills: onlySkills && onlySkills.size > 0 ? onlySkills : undefined,
    pureCategory,
    now: new Date(),
  });

  return (
    <Player
      student={{ id: student.id, name: student.name, avatar: student.avatar }}
      questions={plan.picks.map((p) => questionsById.get(p.questionId)!)}
      reasons={Object.fromEntries(plan.picks.map((p) => [p.questionId, p.reason]))}
      seen={[...new Set(history.map((a) => a.questionId))]}
      initialPoints={progress.totalPoints}
      initialStreak={progress.dailyStreak}
    />
  );
}
