-- Two-way central sync parity: DailyChallenge progress/streak table and soft-delete tombstones on ParentNote.
ALTER TABLE "ParentNote" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE TABLE "DailyChallenge" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "localDate" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "strand" TEXT NOT NULL,
    "difficultyBand" INTEGER NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "isCorrect" BOOLEAN NOT NULL DEFAULT false,
    "bonusPoints" INTEGER NOT NULL DEFAULT 0,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyChallenge_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DailyChallenge_studentId_localDate_key" ON "DailyChallenge"("studentId", "localDate");
CREATE INDEX "DailyChallenge_studentId_localDate_idx" ON "DailyChallenge"("studentId", "localDate");

ALTER TABLE "DailyChallenge" ADD CONSTRAINT "DailyChallenge_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Server-only via Prisma; no Data API access.
ALTER TABLE "DailyChallenge" ENABLE ROW LEVEL SECURITY;
