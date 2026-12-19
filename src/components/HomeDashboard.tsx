"use client";

import Link from "next/link";
import { useState } from "react";
import type { DailyChallengePlan, ProgressPointsSummary } from "@/lib/engine/daily-challenge";

export type CategoryFilterId = "all" | "math" | "logic" | "language" | "world";

export type HomePackItem = {
  id: string;
  title: string;
  emoji: string;
  subtitle: string;
  footer: string | null;
  puzzleCount: number;
  isHero?: boolean;
  href: string;
};

type Props = {
  student: { id: string; name: string; avatar: string };
  students: { id: string; name: string; avatar: string }[];
  progressSummary: ProgressPointsSummary;
  dailyChallengePlan: Omit<DailyChallengePlan, "question" | "completedRecord"> & {
    earnedPoints: number;
    dateLabel: string;
  } | null;
  packsByFilter: Record<CategoryFilterId, HomePackItem[]>;
};

const FILTERS: { id: CategoryFilterId; label: string; icon: string }[] = [
  { id: "all", label: "All", icon: "🎛️" },
  { id: "math", label: "Math", icon: "🧮" },
  { id: "logic", label: "Logic", icon: "🧠" },
  { id: "language", label: "Language", icon: "🗣️" },
  { id: "world", label: "World & Cars", icon: "🌍" },
];

export function HomeDashboard({ student, students, progressSummary, dailyChallengePlan, packsByFilter }: Props) {
  const [filter, setFilter] = useState<CategoryFilterId>("all");
  const [menuOpen, setMenuOpen] = useState(false);
  const packs = packsByFilter[filter] ?? packsByFilter.all;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[580px] flex-col items-center gap-4 px-5 py-4 pb-10">
      {/* Top utility bar: subtle learner badge/switcher + Grown-ups button */}
      <div className="flex w-full items-center justify-between gap-3">
        {students.length > 1 ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="flex min-h-12 items-center gap-2 rounded-full border border-white/15 bg-bg-mid px-3.5 py-2 text-sm font-bold text-cream"
              aria-expanded={menuOpen}
            >
              <span className="text-lg">{student.avatar}</span>
              <span>{student.name}</span>
              <span className="text-xs text-cream-dim">▾</span>
            </button>
            {menuOpen && (
              <div className="absolute left-0 z-20 mt-2 min-w-44 rounded-2xl border border-white/15 bg-bg-mid p-1.5 shadow-xl">
                {students.map((st) => (
                  <Link
                    key={st.id}
                    href={`/?studentId=${st.id}`}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${st.id === student.id ? "bg-gold/20 font-extrabold text-gold" : "font-semibold text-cream hover:bg-bg-hill"}`}
                  >
                    <span>{st.avatar}</span>
                    <span>{st.name}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-2xl">{student.avatar}</span>
            <span className="text-base font-bold text-cream-dim">{student.name}</span>
          </div>
        )}

        <Link
          href={`/parent?studentId=${student.id}`}
          className="flex min-h-12 items-center gap-1.5 rounded-full border border-white/15 bg-bg-mid/90 px-3.5 py-2 text-sm font-bold text-cream-dim hover:text-cream"
        >
          <span aria-hidden>🛡️</span>
          <span>Grown-ups</span>
        </Link>
      </div>

      <h1 className="font-display text-center text-3xl font-extrabold text-cream sm:text-4xl">
        What shall we play, {student.name}?
      </h1>

      {/* Progress & Streak Pills */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="flex items-center gap-1.5 rounded-full border border-gold/45 bg-bg-mid px-3.5 py-1.5 text-sm font-extrabold text-cream">
          <span className="text-gold">★</span>
          <span>{progressSummary.totalPoints} pts</span>
        </div>
        {progressSummary.dailyStreak > 0 && (
          <div className="flex items-center gap-1.5 rounded-full border border-gold/55 bg-bg-mid px-3.5 py-1.5 text-sm font-extrabold text-cream">
            <span>🔥</span>
            <span>{progressSummary.dailyStreak}-day streak</span>
          </div>
        )}
      </div>

      {/* Daily Challenge Card */}
      {dailyChallengePlan && (
        <Link
          href={`/play/${student.id}?daily=1`}
          className={`flex w-full flex-col gap-2.5 rounded-[26px] border-2 p-4.5 shadow-xl transition active:translate-y-0.5 ${
            dailyChallengePlan.isCompletedToday
              ? "border-moss/70 bg-gradient-to-br from-bg-hill to-bg-mid"
              : "border-gold bg-gradient-to-br from-bg-top to-bg-mid"
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className={`text-xs font-extrabold tracking-wider uppercase ${dailyChallengePlan.isCompletedToday ? "text-moss-light" : "text-gold"}`}>
              {dailyChallengePlan.isCompletedToday ? "✓" : "🏆"} DAILY CHALLENGE · {dailyChallengePlan.dateLabel.toUpperCase()}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                dailyChallengePlan.isCompletedToday ? "bg-moss/25 text-moss-light" : "bg-gold text-ink"
              }`}
            >
              {dailyChallengePlan.isCompletedToday ? `✓ +${dailyChallengePlan.earnedPoints} pts` : `+${dailyChallengePlan.bonusPoints} pts`}
            </span>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/10 text-3xl">
              {dailyChallengePlan.strandEmoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl font-extrabold text-cream">{dailyChallengePlan.strandLabel}</div>
              <p className="text-sm text-cream-dim">
                {dailyChallengePlan.isCompletedToday
                  ? "Solved for today. Play again for practice!"
                  : "Hand-picked puzzle tailored to you"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-1 text-xs font-bold text-cream">
              <span>✨</span>
              <span>{dailyChallengePlan.adjustmentSummary}</span>
            </span>
          </div>

          <div
            className={`mt-0.5 flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-base font-extrabold ${
              dailyChallengePlan.isCompletedToday ? "bg-white/10 text-cream" : "bg-gold text-ink"
            }`}
          >
            <span>{dailyChallengePlan.isCompletedToday ? "Play again" : "Start Challenge"}</span>
            <span aria-hidden>→</span>
          </div>
        </Link>
      )}

      {/* Category Filter Chip Bar */}
      <div className="flex w-full gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Puzzle categories">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-bold transition ${
                active
                  ? "border-gold bg-gold text-ink"
                  : "border-white/15 bg-bg-mid text-cream-dim hover:text-cream"
              }`}
            >
              <span aria-hidden>{f.icon}</span>
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>

      {/* Pack Cards */}
      <div className="flex w-full flex-col gap-3.5">
        {packs.map((pack) =>
          pack.isHero ? (
            <Link
              key={pack.id}
              href={pack.href}
              className="flex w-full flex-col items-center gap-2 rounded-[28px] bg-gold px-6 py-6 text-center text-ink shadow-xl active:translate-y-0.5"
            >
              <span className="text-6xl leading-none">{pack.emoji}</span>
              <span className="font-display text-3xl font-extrabold">{pack.title}</span>
              <span className="text-base font-semibold text-ink/80">{pack.subtitle}</span>
              <span className="mt-1 rounded-full bg-ink/15 px-3 py-1 text-xs font-extrabold text-ink">
                {pack.puzzleCount} puzzles
              </span>
            </Link>
          ) : (
            <Link
              key={pack.id}
              href={pack.href}
              className="flex w-full items-center gap-4 rounded-[24px] border border-white/10 bg-bg-mid p-4.5 shadow-lg active:translate-y-0.5"
            >
              <span className="text-5xl leading-none">{pack.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="font-display block text-xl font-extrabold text-cream">{pack.title}</span>
                <span className="block text-sm text-cream-dim">{pack.subtitle}</span>
                {pack.footer && <span className="mt-0.5 block text-xs font-bold text-gold">{pack.footer}</span>}
              </span>
              <span className="shrink-0 rounded-xl bg-bg-hill px-2.5 py-1 text-xs font-bold text-cream-dim">
                {pack.puzzleCount}
              </span>
            </Link>
          ),
        )}
      </div>
    </main>
  );
}
