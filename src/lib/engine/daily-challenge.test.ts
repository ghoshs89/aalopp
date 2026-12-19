import { describe, expect, it } from "vitest";
import { questions, skills } from "@/content/bank";
import {
  computeProgressSummary,
  DAILY_EFFORT_BONUS_POINTS,
  selectDailyChallenge,
  type DailyChallengeRecord,
} from "./daily-challenge";
import type { AttemptRecord } from "./skill-state";

describe("dailyChallenge engine", () => {
  const reviewed = questions.filter((q) => q.reviewStatus === "reviewed");

  it("picks a deterministic daily challenge and adapts difficulty up or down from prior attempts", () => {
    const studentId = "3440aa3f-05a1-4433-bf39-3580e761e155";
    const today = "2026-12-18";

    const p1 = selectDailyChallenge(studentId, reviewed, skills, [], [], today);
    const p2 = selectDailyChallenge(studentId, reviewed, skills, [], [], today);
    expect(p1).not.toBeNull();
    expect(p2?.question.id).toBe(p1?.question.id);
    expect(p1?.adjustment).toBe("STARTING");

    // Answering a question in that strand right steps up (unless already at max band).
    const sameStrandQ = reviewed.find((q) => skills.find((s) => s.code === q.skills[0])?.strand === p1!.strand && q.difficulty.band === 2);
    if (sameStrandQ) {
      const prior: AttemptRecord[] = [
        { questionId: sameStrandQ.id, isCorrect: true, answeredAt: new Date("2026-12-17T15:00:00Z"), localDate: "2026-12-17" },
      ];
      const stepped = selectDailyChallenge(studentId, reviewed, skills, prior, [], today);
      expect(stepped?.previousBand).toBe(2);
      expect(stepped?.targetBand).toBeGreaterThanOrEqual(2);
    }
  });

  it("computes total progress points and multi-day streaks matching Android", () => {
    const attempts: Pick<AttemptRecord, "isCorrect">[] = [
      { isCorrect: true },
      { isCorrect: false },
      { isCorrect: true },
    ];
    const dailies: DailyChallengeRecord[] = [
      {
        id: "s_2026-12-17",
        studentId: "s",
        localDate: "2026-12-17",
        questionId: "b2m-times-ten",
        strand: "OPERATIONS_ALGEBRA",
        difficultyBand: 3,
        completed: true,
        isCorrect: true,
        bonusPoints: 40,
        completedAt: new Date("2026-12-17T18:00:00Z"),
      },
      {
        id: "s_2026-12-18",
        studentId: "s",
        localDate: "2026-12-18",
        questionId: "b2m-times-ten",
        strand: "OPERATIONS_ALGEBRA",
        difficultyBand: 3,
        completed: true,
        isCorrect: false,
        bonusPoints: DAILY_EFFORT_BONUS_POINTS,
        completedAt: new Date("2026-12-18T18:00:00Z"),
      },
    ];

    const summary = computeProgressSummary(attempts, dailies, "2026-12-18");
    expect(summary).toEqual({
      regularPoints: 20,
      dailyBonusPoints: 55,
      totalPoints: 75,
      dailyCompletedCount: 2,
      dailyStreak: 2,
    });
  });
});
