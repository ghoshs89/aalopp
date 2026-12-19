import type { PrismaClient } from "@/generated/prisma/client";

type PullDb = Pick<PrismaClient, "$transaction" | "student" | "practiceSession" | "attempt" | "dailyChallenge" | "parentNote">;

export type SyncStatePayload = {
  serverTime: string;
  incremental: boolean;
  students: { id: string; name: string; avatar: string; createdAt: string }[];
  sessions: { id: string; studentId: string; startedAt: string; endedAt: string | null }[];
  attempts: {
    id: string;
    studentId: string;
    sessionId: string;
    questionId: string;
    response: unknown;
    isCorrect: boolean;
    confidence: "LOW" | "MEDIUM" | "HIGH" | null;
    firstActionMs: number | null;
    totalMs: number;
    listenCount: number;
    answeredAt: string;
    localDate: string | null;
    selectionReason: string | null;
    scratchpad: "NONE" | "DIGITAL" | "PAPER" | null;
    scratchpadStrokes: number | null;
  }[];
  dailyChallenges: {
    id: string;
    studentId: string;
    localDate: string;
    questionId: string;
    strand: string;
    difficultyBand: number;
    completed: boolean;
    isCorrect: boolean;
    bonusPoints: number;
    completedAt: string | null;
  }[];
  notes: {
    id: string;
    studentId: string;
    body: string;
    authorEmail: string;
    createdAt: string;
    deletedAt: string | null;
  }[];
};

/**
 * Exports either a full snapshot (when `since` is omitted) or an incremental delta inside a repeatable-read
 * transaction so concurrent uploads never fall between two pull cursors.
 */
export async function loadSyncState(db: PullDb, since?: Date): Promise<SyncStatePayload> {
  return db.$transaction(
    async (tx) => {
      const serverTime = new Date().toISOString();
      const [students, attempts, dailyChallenges, notes] = await Promise.all([
        tx.student.findMany({ orderBy: { createdAt: "asc" } }),
        tx.attempt.findMany({
          where: since ? { receivedAt: { gte: since } } : undefined,
          orderBy: { answeredAt: "asc" },
        }),
        tx.dailyChallenge.findMany({
          where: since ? { updatedAt: { gte: since } } : undefined,
          orderBy: { localDate: "desc" },
        }),
        tx.parentNote.findMany({
          where: since ? { OR: [{ createdAt: { gte: since } }, { deletedAt: { gte: since } }] } : undefined,
          orderBy: { createdAt: "desc" },
        }),
      ]);

      const attemptSessionIds = [...new Set(attempts.map((a) => a.sessionId))];
      const sessions = await tx.practiceSession.findMany({
        where: since
          ? {
              OR: [
                { startedAt: { gte: since } },
                { endedAt: { gte: since } },
                ...(attemptSessionIds.length > 0 ? [{ id: { in: attemptSessionIds } }] : []),
              ],
            }
          : undefined,
        orderBy: { startedAt: "asc" },
      });

      return {
        serverTime,
        incremental: Boolean(since),
        students: students.map((s) => ({
          id: s.id,
          name: s.name,
          avatar: s.avatar,
          createdAt: s.createdAt.toISOString(),
        })),
        sessions: sessions.map((s) => ({
          id: s.id,
          studentId: s.studentId,
          startedAt: s.startedAt.toISOString(),
          endedAt: s.endedAt ? s.endedAt.toISOString() : null,
        })),
        attempts: attempts.map((a) => ({
          id: a.id,
          studentId: a.studentId,
          sessionId: a.sessionId,
          questionId: a.questionId,
          response: a.response,
          isCorrect: a.isCorrect,
          confidence: a.confidence,
          firstActionMs: a.firstActionMs,
          totalMs: a.totalMs,
          listenCount: a.listenCount,
          answeredAt: a.answeredAt.toISOString(),
          localDate: a.localDate,
          selectionReason: a.selectionReason,
          scratchpad: a.scratchpad,
          scratchpadStrokes: a.scratchpadStrokes,
        })),
        dailyChallenges: dailyChallenges.map((dc) => ({
          id: dc.id,
          studentId: dc.studentId,
          localDate: dc.localDate,
          questionId: dc.questionId,
          strand: dc.strand,
          difficultyBand: dc.difficultyBand,
          completed: dc.completed,
          isCorrect: dc.isCorrect,
          bonusPoints: dc.bonusPoints,
          completedAt: dc.completedAt ? dc.completedAt.toISOString() : null,
        })),
        notes: notes.map((n) => ({
          id: n.id,
          studentId: n.studentId,
          body: n.body,
          authorEmail: n.authorEmail,
          createdAt: n.createdAt.toISOString(),
          deletedAt: n.deletedAt ? n.deletedAt.toISOString() : null,
        })),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
