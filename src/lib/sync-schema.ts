import { z } from "zod";

export const ResponseSchema = z.discriminatedUnion("type", [
  // `value` records the exact choice text shown on screen so a future choice reorder never flips a queued offline grade.
  z.object({ type: z.literal("choice"), index: z.int().min(0), value: z.string().min(1).optional() }),
  z.object({ type: z.literal("numeric"), value: z.number() }),
  // `index` is his first tap and the only one graded. `secondIndex` is the tap after a "look earlier" nudge.
  z.object({ type: z.literal("step"), index: z.int().min(0), secondIndex: z.int().min(0).optional() }),
  // Interactive ordering board: the list of items placed from first slot to last.
  z.object({ type: z.literal("order"), order: z.array(z.string().min(1)).min(2).max(6) }),
]);

const uuidSchema = z.uuid();
const syncAttemptIdSchema = z.union([
  uuidSchema,
  z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:[a-z0-9_-]+$/i),
]);
const syncDailyChallengeIdSchema = z.union([
  uuidSchema,
  z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}_\d{4}-\d{2}-\d{2}$/),
]);

export const StudentItemSchema = z.object({
  kind: z.literal("student"),
  id: uuidSchema,
  name: z.string().trim().min(1).max(80),
  avatar: z.string().min(1).max(16),
  createdAt: z.iso.datetime(),
});

export const AttemptItemSchema = z.object({
  kind: z.literal("attempt"),
  id: syncAttemptIdSchema,
  studentId: z.string().min(1).max(200),
  sessionId: uuidSchema,
  sessionStartedAt: z.iso.datetime(),
  questionId: z.string().min(1),
  response: ResponseSchema,
  confidence: z.enum(["LOW", "MEDIUM", "HIGH"]).nullable(),
  firstActionMs: z.int().min(0).nullable(),
  totalMs: z.int().min(0),
  listenCount: z.int().min(0),
  answeredAt: z.iso.datetime(),
  // Optional so an older copy of the app cached on a device can still upload; the server falls back to the UTC date.
  localDate: z.iso.date().optional(),
  selectionReason: z.string().max(200).optional(),
  // How the child worked it out. Drawings themselves are never uploaded.
  scratchpad: z.enum(["NONE", "DIGITAL", "PAPER"]).optional(),
  scratchpadStrokes: z.int().min(0).max(100_000).optional(),
});

export const SessionEndItemSchema = z.object({
  kind: z.literal("sessionEnd"),
  id: uuidSchema,
  studentId: z.string().min(1).max(200),
  sessionId: uuidSchema,
  sessionStartedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
});

export const DailyChallengeItemSchema = z.object({
  kind: z.literal("dailyChallenge"),
  id: syncDailyChallengeIdSchema,
  studentId: z.string().min(1).max(200),
  localDate: z.iso.date(),
  questionId: z.string().min(1),
  strand: z.string().min(1).max(80),
  difficultyBand: z.int().min(1).max(5),
  completed: z.boolean(),
  isCorrect: z.boolean(),
  bonusPoints: z.int().min(0).max(500),
  completedAt: z.iso.datetime().nullable(),
});

export const NoteUpsertItemSchema = z.object({
  kind: z.literal("noteUpsert"),
  id: uuidSchema,
  studentId: z.string().min(1).max(200),
  body: z.string().trim().min(1).max(2000),
  authorEmail: z.string().min(1).max(200).optional(),
  createdAt: z.iso.datetime(),
});

export const NoteDeleteItemSchema = z.object({
  kind: z.literal("noteDelete"),
  id: uuidSchema,
  deletedAt: z.iso.datetime().optional(),
});

export const SyncItemSchema = z.discriminatedUnion("kind", [
  StudentItemSchema,
  AttemptItemSchema,
  SessionEndItemSchema,
  DailyChallengeItemSchema,
  NoteUpsertItemSchema,
  NoteDeleteItemSchema,
]);
export const SyncRequestSchema = z.object({ items: z.array(SyncItemSchema).min(1).max(100) });

export type SyncItem = z.infer<typeof SyncItemSchema>;
export type AttemptItem = z.infer<typeof AttemptItemSchema>;
export type StudentItem = z.infer<typeof StudentItemSchema>;
export type DailyChallengeItem = z.infer<typeof DailyChallengeItemSchema>;
export type NoteUpsertItem = z.infer<typeof NoteUpsertItemSchema>;
