import { describe, expect, it, vi } from "vitest";
import { loadSyncState } from "./sync-state";

describe("loadSyncState", () => {
  it("exports full snapshot and serializes timestamps and tombstones cleanly", async () => {
    const t0 = new Date("2026-12-18T12:00:00.000Z");
    const t1 = new Date("2026-12-18T12:05:00.000Z");

    const tx = {
      student: { findMany: vi.fn().mockResolvedValue([{ id: "s1", name: "Aishik", avatar: "🏎️", createdAt: t0 }]) },
      attempt: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "a1",
            studentId: "s1",
            sessionId: "sess1",
            questionId: "b2m-times-ten",
            response: { type: "numeric", value: 60 },
            isCorrect: true,
            confidence: null,
            firstActionMs: 1200,
            totalMs: 4000,
            listenCount: 0,
            answeredAt: t1,
            localDate: "2026-12-18",
            selectionReason: "Practice",
            scratchpad: "NONE",
            scratchpadStrokes: 0,
          },
        ]),
      },
      dailyChallenge: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "s1_2026-12-18",
            studentId: "s1",
            localDate: "2026-12-18",
            questionId: "b2m-times-ten",
            strand: "OPERATIONS_ALGEBRA",
            difficultyBand: 3,
            completed: true,
            isCorrect: true,
            bonusPoints: 40,
            completedAt: t1,
          },
        ]),
      },
      parentNote: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "n1",
            studentId: "s1",
            body: "Deleted note",
            authorEmail: "ghosh.soumalya@gmail.com",
            createdAt: t0,
            deletedAt: t1,
          },
        ]),
      },
      practiceSession: {
        findMany: vi.fn().mockResolvedValue([{ id: "sess1", studentId: "s1", startedAt: t0, endedAt: t1 }]),
      },
    };

    const db = {
      $transaction: vi.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    };

    const snap = await loadSyncState(db as unknown as Parameters<typeof loadSyncState>[0]);
    expect(snap.incremental).toBe(false);
    expect(snap.students).toHaveLength(1);
    expect(snap.attempts[0].answeredAt).toBe(t1.toISOString());
    expect(snap.dailyChallenges[0].completedAt).toBe(t1.toISOString());
    expect(snap.notes[0].deletedAt).toBe(t1.toISOString());
    expect(snap.sessions[0].endedAt).toBe(t1.toISOString());
  });
});
