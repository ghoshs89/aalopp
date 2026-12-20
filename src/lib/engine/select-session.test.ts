import { describe, expect, it } from "vitest";
import { questions, questionsById, skills, themes } from "@/content/bank";
import type { AttemptRecord } from "./skill-state";
import { computeSkillStates } from "./skill-state";
import { computeWorkingBands, selectSession, SESSION_SIZE, THEMED_CORE_ITEMS } from "./select-session";

const reviewed = questions.filter((q) => q.reviewStatus === "reviewed");
const skillByCode = new Map(skills.map((s) => [s.code, s]));
const isConvention = (id: string) => questionsById.get(id)!.skills.some((c) => skillByCode.get(c)!.isConvention);

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

let tick = 0;
const attempt = (questionId: string, isCorrect: boolean, localDate: string): AttemptRecord => ({
  questionId,
  isCorrect,
  localDate,
  answeredAt: new Date(Date.parse(`${localDate}T12:00:00Z`) + tick++ * 1000),
});
const idsFor = (skill: string) => reviewed.filter((q) => q.skills[0] === skill).map((q) => q.id);

describe("selectSession", () => {
  it("picks a full session of distinct questions, each with a reason", () => {
    const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(1));
    expect(plan.picks).toHaveLength(SESSION_SIZE);
    expect(new Set(plan.picks.map((p) => p.questionId)).size).toBe(SESSION_SIZE);
    for (const p of plan.picks) expect(p.reason.length).toBeGreaterThan(5);
  });

  it("always includes at least 3 applied-convention questions and at most 2 questions per skill", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(seed));
      expect(plan.picks.filter((p) => isConvention(p.questionId)).length).toBeGreaterThanOrEqual(3);
      const perSkill = new Map<string, number>();
      for (const p of plan.picks) for (const code of questionsById.get(p.questionId)!.skills) perSkill.set(code, (perSkill.get(code) ?? 0) + 1);
      expect(Math.max(...perSkill.values())).toBeLessThanOrEqual(2);
    }
  });

  it("puts a skill that is due for review into the session", () => {
    const coins = idsFor("MATH-MD-COINS");
    const history = [
      attempt(coins[0], true, "2026-09-01"),
      attempt(coins[1], true, "2026-09-01"),
      attempt(coins[2], true, "2026-09-02"),
      attempt(coins[3], true, "2026-09-02"),
      attempt(coins[4], true, "2026-09-02"),
    ];
    const states = computeSkillStates(skills, questionsById, history, "2026-09-10");
    expect(states.get("MATH-MD-COINS")!.status).toBe("review-due");
    const plan = selectSession(reviewed, skills, history, "2026-09-10", seeded(4));
    const review = plan.picks.find((p) => p.reason.startsWith("Review: Counting coins"));
    expect(review).toBeDefined();
  });

  it("brings back a question missed on an earlier day, but not one missed today", () => {
    const target = reviewed.find((q) => !isConvention(q.id) && q.difficulty.band === 2)!.id;
    const yesterday = selectSession(reviewed, skills, [attempt(target, false, "2026-09-12")], "2026-09-13", seeded(2));
    expect(yesterday.picks.find((p) => p.questionId === target)?.reason).toMatch(/^Try again/);
    const today = selectSession(reviewed, skills, [attempt(target, false, "2026-09-13")], "2026-09-13", seeded(2));
    expect(today.picks.map((p) => p.questionId)).not.toContain(target);
  });

  it("does not repeat a question answered right in the last 14 days while others are available", () => {
    const answered = reviewed.slice(0, 60).map((q) => attempt(q.id, true, "2026-09-05"));
    const plan = selectSession(reviewed, skills, answered, "2026-09-13", seeded(9));
    const recent = new Set(answered.map((a) => a.questionId));
    expect(plan.picks.filter((p) => recent.has(p.questionId))).toEqual([]);
  });

  it("gives stretch slots to questions one band above the working band and puts them last", () => {
    const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(5));
    const stretch = plan.picks.filter((p) => p.reason.includes("Stretch question"));
    expect(stretch.length).toBeGreaterThanOrEqual(1);
    expect(stretch.length).toBeLessThanOrEqual(2);
    expect(plan.picks.slice(-stretch.length)).toEqual(stretch);
    for (const p of stretch) {
      const q = questionsById.get(p.questionId)!;
      expect(q.difficulty.band).toBe(plan.workingBands[skillByCode.get(q.skills[0])!.strand] + 1);
    }
  });

  it("relaxes the repeat rule rather than returning a short session from a small pool", () => {
    const pool = reviewed.slice(0, 6);
    const plan = selectSession(pool, skills, pool.map((q) => attempt(q.id, true, "2026-09-13")), "2026-09-13", seeded(3), 4);
    expect(plan.picks).toHaveLength(4);
    expect(plan.picks.every((p) => p.reason.startsWith("Extra practice") || p.reason.includes(":"))).toBe(true);
  });

  it("still introduces a new skill when many skills are already in progress", () => {
    // Give him a scattered history across many skills, so every one of them sits in "learning" and outscores a new
    // skill. Before the new-skill slot existed this starved whole strands: 200 draws produced no new skill at all.
    let history: AttemptRecord[] = [];
    for (const skill of skills.slice(0, 24)) {
      const ids = idsFor(skill.code).slice(0, 2);
      history = history.concat(ids.map((id, i) => attempt(id, i === 0, "2026-09-05")));
    }
    const states = computeSkillStates(skills, questionsById, history, "2026-09-13");
    const learning = [...states.values()].filter((s) => s.status === "learning").length;
    expect(learning, "the history needs plenty of skills in progress for this to mean anything").toBeGreaterThanOrEqual(15);

    for (let seed = 1; seed <= 20; seed++) {
      const plan = selectSession(reviewed, skills, history, "2026-09-13", seeded(seed));
      const introduced = plan.picks.filter((p) => p.reason.startsWith("New skill:"));
      expect(introduced.length, `seed ${seed}`).toBeGreaterThanOrEqual(1);
    }
  });

  it("is deterministic for the same seed", () => {
    const a = selectSession(reviewed, skills, [], "2026-09-13", seeded(11));
    const b = selectSession(reviewed, skills, [], "2026-09-13", seeded(11));
    expect(a).toEqual(b);
  });
});

describe("selectSession with a picked theme", () => {
  const themeSkills = new Set(themes.flatMap((t) => t.skills));
  const inSkills = (id: string, set: Set<string>) => questionsById.get(id)!.skills.some((c) => set.has(c));

  for (const theme of themes) {
    it(`fills a ${theme.id} session with the theme plus ${THEMED_CORE_ITEMS} questions from outside every theme`, () => {
      const onlySkills = new Set(theme.skills);
      for (let seed = 1; seed <= 25; seed++) {
        const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(seed), SESSION_SIZE, { themeSkills, onlySkills });
        const ids = plan.picks.map((p) => p.questionId);
        expect(ids).toHaveLength(SESSION_SIZE);
        const core = ids.filter((id) => !inSkills(id, themeSkills));
        expect(core, `seed ${seed}`).toHaveLength(THEMED_CORE_ITEMS);
        expect(core.some(isConvention), `seed ${seed}: an everyday skill among the core picks`).toBe(true);
        expect(ids.filter((id) => !core.includes(id)).every((id) => inSkills(id, onlySkills)), `seed ${seed}: nothing from another theme`).toBe(true);
      }
    });
  }

  it("puts a question missed on an earlier day among the core picks", () => {
    const target = reviewed.find((q) => !isConvention(q.id) && !inSkills(q.id, themeSkills) && q.difficulty.band === 2)!.id;
    const onlySkills = new Set(themes[0].skills);
    const plan = selectSession(reviewed, skills, [attempt(target, false, "2026-09-12")], "2026-09-13", seeded(6), SESSION_SIZE, { themeSkills, onlySkills });
    expect(plan.picks.find((p) => p.questionId === target)?.reason).toMatch(/^Try again/);
  });

  it("asks at most one question per brand or country", () => {
    for (const theme of themes) {
      for (let seed = 1; seed <= 25; seed++) {
        const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(seed), SESSION_SIZE, { themeSkills, onlySkills: new Set(theme.skills) });
        const topics = plan.picks.map((p) => questionsById.get(p.questionId)!.topic).filter(Boolean);
        expect(new Set(topics).size, `${theme.id} seed ${seed}: ${topics.join(", ")}`).toBe(topics.length);
      }
    }
  });
});

describe("computeWorkingBands", () => {
  it("starts at band 2 and moves up once a band is passed", () => {
    const bandTwoGeometry = reviewed.filter((q) => skillByCode.get(q.skills[0])!.strand === "GEOMETRY_SPATIAL" && q.difficulty.band === 2).slice(0, 3);
    expect(bandTwoGeometry).toHaveLength(3);
    const history = bandTwoGeometry.map((q, i) => attempt(q.id, i !== 0, "2026-09-10"));
    const bands = computeWorkingBands(reviewed, skillByCode, history);
    expect(bands.GEOMETRY_SPATIAL).toBe(3);
    expect(bands.LOGIC_CS).toBe(2);
  });

  it("does not move up with fewer than 2 in 3 right", () => {
    const qs = reviewed.filter((q) => skillByCode.get(q.skills[0])!.strand === "LOGIC_CS" && q.difficulty.band === 2).slice(0, 3);
    const history = qs.map((q, i) => attempt(q.id, i === 0, "2026-09-10"));
    expect(computeWorkingBands(reviewed, skillByCode, history).LOGIC_CS).toBe(2);
  });

  it("uses per-strand starting bands calibrated to outside diagnostics", () => {
    const bands = computeWorkingBands(reviewed, skillByCode, []);
    expect(bands.OPERATIONS_ALGEBRA).toBe(3);
    expect(bands.NUMBER_BASE_TEN).toBe(3);
    expect(bands.MEASUREMENT_DATA).toBe(2);
    expect(bands.GEOMETRY_SPATIAL).toBe(2);
  });

  it("uses a rolling window so early misses age out and recent slumps step back down", () => {
    const qs = reviewed.filter((q) => skillByCode.get(q.skills[0])!.strand === "LOGIC_CS" && q.difficulty.band === 3);
    const recovered = [
      attempt(qs[0].id, false, "2026-09-01"),
      attempt(qs[1].id, false, "2026-09-02"),
      attempt(qs[2].id, false, "2026-09-03"),
      attempt(qs[3].id, true, "2026-09-10"),
      attempt(qs[4].id, true, "2026-09-11"),
      attempt(qs[5].id, true, "2026-09-12"),
      attempt(qs[6].id, true, "2026-09-13"),
      attempt(qs[7].id, true, "2026-09-14"),
      attempt(qs[8].id, true, "2026-09-15"),
    ];
    expect(computeWorkingBands(reviewed, skillByCode, recovered).LOGIC_CS).toBe(4);

    const slumped = [
      attempt(qs[0].id, true, "2026-09-01"),
      attempt(qs[1].id, true, "2026-09-02"),
      attempt(qs[2].id, true, "2026-09-03"),
      attempt(qs[3].id, false, "2026-09-10"),
      attempt(qs[4].id, false, "2026-09-11"),
      attempt(qs[5].id, false, "2026-09-12"),
    ];
    expect(computeWorkingBands(reviewed, skillByCode, slumped).LOGIC_CS).toBe(2);

    // Passing band 3 then missing 8 distinct band-4 questions must step back down from 4 to 3.
    const oa3 = reviewed.filter((q) => skillByCode.get(q.skills[0])!.strand === "OPERATIONS_ALGEBRA" && q.difficulty.band === 3).slice(0, 3);
    const oa4 = reviewed.filter((q) => skillByCode.get(q.skills[0])!.strand === "OPERATIONS_ALGEBRA" && q.difficulty.band === 4).slice(0, 8);
    expect(oa4.length).toBeGreaterThanOrEqual(8);
    const stuckCheck = [
      ...oa3.map((q, i) => attempt(q.id, true, `2026-09-0${i + 1}`)),
      ...oa4.map((q, i) => attempt(q.id, false, `2026-09-${String(10 + i).padStart(2, "0")}`)),
    ];
    expect(computeWorkingBands(reviewed, skillByCode, stuckCheck).OPERATIONS_ALGEBRA).toBe(3);
  });

  it("never exceeds MAX_RETRIES in a session even when many missed questions are waiting", () => {
    const missed = reviewed
      .filter((q) => !isConvention(q.id) && skillByCode.get(q.skills[0])!.strand !== "HUMANITIES")
      .slice(0, 6)
      .map((q) => attempt(q.id, false, "2026-09-12"));
    const plan = selectSession(reviewed, skills, missed, "2026-09-13", seeded(42));
    const retries = plan.picks.filter((p) => p.reason.startsWith("Try again:"));
    expect(retries.length).toBeLessThanOrEqual(2);
  });

  it("caps Humanities items in ordinary sessions so core math and logic strands are served on cold start", () => {
    const themeSkills = new Set(themes.flatMap((t) => t.skills));
    let humanitiesPicks = 0;
    let oaPicks = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(seed), SESSION_SIZE, { themeSkills });
      const hum = plan.picks.filter((p) => skillByCode.get(questionsById.get(p.questionId)!.skills[0])!.strand === "HUMANITIES").length;
      expect(hum, `seed ${seed}`).toBeLessThanOrEqual(2);
      humanitiesPicks += hum;
      oaPicks += plan.picks.filter((p) => skillByCode.get(questionsById.get(p.questionId)!.skills[0])!.strand === "OPERATIONS_ALGEBRA").length;
    }
    expect(humanitiesPicks).toBeLessThanOrEqual(400);
    expect(oaPicks).toBeGreaterThan(0);
  });

  it("penalizes questions answered in the last 10 minutes when alternatives exist", () => {
    const pool = reviewed.filter((q) => q.skills.includes("MATH-MD-BAR-GRAPH")).slice(0, 8);
    expect(pool.length).toBeGreaterThanOrEqual(8);
    const now = new Date("2026-09-13T12:10:00Z");
    const justAnswered: AttemptRecord = {
      questionId: pool[0].id,
      isCorrect: false,
      localDate: "2026-09-13",
      answeredAt: new Date("2026-09-13T12:05:00Z"),
    };
    const allBlocked = pool.map((q) =>
      q.id === pool[0].id
        ? justAnswered
        : { questionId: q.id, isCorrect: true, localDate: "2026-09-13", answeredAt: new Date("2026-09-13T10:00:00Z") },
    );
    const plan = selectSession(pool, skills, allBlocked, "2026-09-13", seeded(7), 4, { now, pureCategory: true, onlySkills: new Set(["MATH-MD-BAR-GRAPH"]) });
    expect(plan.picks).toHaveLength(4);
    expect(plan.picks.map((p) => p.questionId)).not.toContain(pool[0].id);
  });

  it("supports the Race Track Focus Quest skill set strictly when pureCategory is true", async () => {
    const { isFocusIxlSkill } = await import("../focus-quest");
    const focusSkills = new Set(skills.filter((s) => isFocusIxlSkill(s.code)).map((s) => s.code));
    expect(focusSkills.has("MATH-MD-BAR-GRAPH")).toBe(true);
    expect(focusSkills.has("MATH-GEO-QUADRILATERALS")).toBe(true);
    expect(focusSkills.has("MATH-NBT-ROUNDING")).toBe(true);
    expect(focusSkills.has("LANG-EN-OPINION-EVIDENCE")).toBe(true);
    const plan = selectSession(reviewed, skills, [], "2026-09-13", seeded(12), SESSION_SIZE, { onlySkills: focusSkills, pureCategory: true });
    expect(plan.picks).toHaveLength(SESSION_SIZE);
    for (const p of plan.picks) {
      expect(questionsById.get(p.questionId)!.skills.some((c) => focusSkills.has(c))).toBe(true);
    }
  });
});
