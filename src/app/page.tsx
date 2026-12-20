import Link from "next/link";
import { redirect } from "next/navigation";
import { questions, skills, themes } from "@/content/bank";
import { HomeDashboard, type CategoryFilterId, type HomePackItem } from "@/components/HomeDashboard";
import { requireFamilyUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { computeProgressSummary, selectDailyChallenge, type DailyChallengeRecord } from "@/lib/engine/daily-challenge";
import { THEMED_CORE_ITEMS } from "@/lib/engine/select-session";
import { FOCUS_IXL_ID, isFocusIxlSkill } from "@/lib/focus-quest";
import { householdToday } from "@/lib/household-time";
import { STRAND_LABEL } from "@/lib/labels";

function formatShortDate(localDate: string): string {
  const d = new Date(`${localDate}T12:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export async function loadHomeProps(requestedStudentId?: string) {
  const students = await db.student.findMany({ orderBy: { createdAt: "asc" } });
  const student = (requestedStudentId ? students.find((s) => s.id === requestedStudentId) : undefined) ?? students[0];
  if (!student) return null;

  const [{ today }, attemptRows, dailyRows] = await Promise.all([
    householdToday(),
    db.attempt.findMany({
      where: { studentId: student.id },
      select: { questionId: true, isCorrect: true, answeredAt: true, localDate: true },
      orderBy: { answeredAt: "asc" },
    }),
    db.dailyChallenge.findMany({
      where: { studentId: student.id },
      orderBy: { localDate: "desc" },
    }),
  ]);

  const attempts = attemptRows.map((a) => ({
    questionId: a.questionId,
    isCorrect: a.isCorrect,
    answeredAt: a.answeredAt,
    localDate: a.localDate ?? a.answeredAt.toISOString().slice(0, 10),
  }));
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

  const reviewed = questions.filter((q) => q.reviewStatus === "reviewed");
  const reviewedSkillSet = new Set(reviewed.flatMap((q) => q.skills));
  const playableThemes = themes.filter((t) => t.skills.some((c) => reviewedSkillSet.has(c)));
  const skillByCode = new Map(skills.map((s) => [s.code, s]));
  const countFor = (codes: Set<string>) => reviewed.filter((q) => q.skills.some((c) => codes.has(c))).length;

  const progressSummary = computeProgressSummary(attempts, dailies, today);
  const dailyPlan = selectDailyChallenge(student.id, reviewed, skills, attempts, dailies, today);

  const mathSkills = new Set(skills.filter((s) => s.domain === "MATHEMATICS").map((s) => s.code));
  const focusIxlSkills = new Set(skills.filter((s) => isFocusIxlSkill(s.code)).map((s) => s.code));
  const logicSkills = skills.filter((s) => s.domain === "LOGIC_CS");
  const langSkills = skills.filter((s) => s.domain === "LANGUAGES");
  const worldSkills = new Set(skills.filter((s) => s.domain === "HUMANITIES").map((s) => s.code));

  const focusIxlPack: HomePackItem = {
    id: "focus_ixl",
    title: "Race Track Focus Quest",
    emoji: "🏁",
    subtitle: "Measurement, clocks, bar graphs, rounding, quads & evidence",
    footer: "Featured growth quest",
    puzzleCount: countFor(focusIxlSkills),
    href: `/play/${student.id}?category=${FOCUS_IXL_ID}`,
  };

  const themePack = (t: (typeof themes)[number]): HomePackItem => ({
    id: `theme_${t.id}`,
    title: t.name,
    emoji: t.emoji,
    subtitle: t.skills.map((c) => skillByCode.get(c)?.name).filter(Boolean).slice(0, 4).join(", "),
    footer: `Plus ${THEMED_CORE_ITEMS} of today's puzzles`,
    puzzleCount: countFor(new Set(t.skills)),
    href: `/play/${student.id}?theme=${t.id}`,
  });

  const packsByFilter: Record<CategoryFilterId, HomePackItem[]> = {
    all: [
      {
        id: "todays_puzzles",
        title: "Today's puzzles",
        emoji: "🧩",
        subtitle: "Picked just for you",
        footer: null,
        puzzleCount: reviewed.length,
        isHero: true,
        href: `/play/${student.id}`,
      },
      focusIxlPack,
      ...playableThemes.map(themePack),
      {
        id: "domain_math",
        title: "Math Mix",
        emoji: "🔢",
        subtitle: "Algebra, place value, geometry, time, money and measuring",
        footer: "Focused math practice",
        puzzleCount: countFor(mathSkills),
        href: `/play/${student.id}?category=domain:MATHEMATICS`,
      },
      {
        id: "domain_language",
        title: "Reading and Languages",
        emoji: "📖",
        subtitle: "Reading comprehension, Spanish, French and Bengali vocabulary",
        footer: "Focused language practice",
        puzzleCount: countFor(new Set(langSkills.map((s) => s.code))),
        href: `/play/${student.id}?category=domain:LANGUAGES`,
      },
    ],
    math: [
      {
        id: "hero_math",
        title: "All Math puzzles",
        emoji: "🔢",
        subtitle: "Adaptive mix across every math strand",
        footer: null,
        puzzleCount: countFor(mathSkills),
        isHero: true,
        href: `/play/${student.id}?category=domain:MATHEMATICS`,
      },
      focusIxlPack,
      ...(
        [
          ["OPERATIONS_ALGEBRA", "➕", "Operations & Algebraic Thinking"],
          ["NUMBER_BASE_TEN", "🔟", "Numbers, Fractions & Place Value"],
          ["GEOMETRY_SPATIAL", "📐", "Geometry & Spatial Reasoning"],
          ["MEASUREMENT_DATA", "📏", "Measurement, Time, Money & Data"],
        ] as const
      ).map(([strand, emoji, title]) => {
        const strandSkills = skills.filter((s) => s.strand === strand);
        return {
          id: `strand_${strand.toLowerCase()}`,
          title,
          emoji,
          subtitle: strandSkills.slice(0, 4).map((s) => s.name).join(", "),
          footer: null,
          puzzleCount: countFor(new Set(strandSkills.map((s) => s.code))),
          href: `/play/${student.id}?category=strand:${strand}`,
        };
      }),
    ],
    logic: [
      {
        id: "hero_logic",
        title: "All Logic & CS puzzles",
        emoji: "🧠",
        subtitle: "Patterns, analogies, ordering, matrices and debugging",
        footer: null,
        puzzleCount: countFor(new Set(logicSkills.map((s) => s.code))),
        isHero: true,
        href: `/play/${student.id}?category=domain:LOGIC_CS`,
      },
      ...playableThemes.filter((t) => t.skills.some((c) => skillByCode.get(c)?.domain === "LOGIC_CS")).map(themePack),
      ...logicSkills.map((sk) => ({
        id: `skill_${sk.code.toLowerCase()}`,
        title: sk.name,
        emoji: "🔍",
        subtitle: STRAND_LABEL[sk.strand] ?? sk.strand,
        footer: null,
        puzzleCount: countFor(new Set([sk.code])),
        href: `/play/${student.id}?category=skill:${sk.code}`,
      })),
    ],
    language: [
      {
        id: "hero_language",
        title: "All Reading & Language puzzles",
        emoji: "📖",
        subtitle: "Stories, inference, Spanish, French and Bengali words",
        footer: null,
        puzzleCount: countFor(new Set(langSkills.map((s) => s.code))),
        isHero: true,
        href: `/play/${student.id}?category=domain:LANGUAGES`,
      },
      ...langSkills.map((sk) => ({
        id: `skill_${sk.code.toLowerCase()}`,
        title: sk.name,
        emoji: sk.code.includes("ES") ? "🇪🇸" : sk.code.includes("FR") ? "🇫🇷" : sk.code.includes("BN") ? "🇮🇳" : "📚",
        subtitle: STRAND_LABEL[sk.strand] ?? sk.strand,
        footer: null,
        puzzleCount: countFor(new Set([sk.code])),
        href: `/play/${student.id}?category=skill:${sk.code}`,
      })),
    ],
    world: [
      {
        id: "hero_world",
        title: "All World & Cars puzzles",
        emoji: "🌍",
        subtitle: "Flags, countries, capitals, car logos and facts",
        footer: null,
        puzzleCount: countFor(worldSkills),
        isHero: true,
        href: `/play/${student.id}?category=domain:HUMANITIES`,
      },
      ...playableThemes.filter((t) => t.skills.some((c) => skillByCode.get(c)?.domain === "HUMANITIES")).map(themePack),
    ],
  };

  return {
    student: { id: student.id, name: student.name, avatar: student.avatar },
    students: students.map((s) => ({ id: s.id, name: s.name, avatar: s.avatar })),
    progressSummary,
    dailyChallengePlan: dailyPlan
      ? {
          localDate: dailyPlan.localDate,
          strand: dailyPlan.strand,
          strandLabel: dailyPlan.strandLabel,
          strandEmoji: dailyPlan.strandEmoji,
          targetBand: dailyPlan.targetBand,
          previousBand: dailyPlan.previousBand,
          adjustment: dailyPlan.adjustment,
          adjustmentSummary: dailyPlan.adjustmentSummary,
          bonusPoints: dailyPlan.bonusPoints,
          isCompletedToday: dailyPlan.isCompletedToday,
          earnedPoints: dailyPlan.completedRecord?.bonusPoints ?? dailyPlan.bonusPoints,
          dateLabel: formatShortDate(dailyPlan.localDate),
        }
      : null,
    packsByFilter,
  };
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  await requireFamilyUser();
  const { studentId } = await searchParams;
  const props = await loadHomeProps(typeof studentId === "string" ? studentId : undefined);
  if (!props) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-6 px-4 py-10 text-center">
        <p className="text-xl text-cream-dim">No players yet. Run the seed script or add one in Grown-ups.</p>
        <Link href="/parent" className="big-button bg-gold text-ink">
          Grown-ups
        </Link>
      </main>
    );
  }
  if (typeof studentId === "string" && studentId !== props.student.id) {
    redirect("/");
  }
  return <HomeDashboard {...props} />;
}
