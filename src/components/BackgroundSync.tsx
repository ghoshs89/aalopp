"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { startBackgroundSync } from "@/lib/outbox";

/** Keeps offline answers syncing across every page and refreshes server data once queued writes land. */
export function BackgroundSync() {
  const router = useRouter();
  useEffect(() => {
    const stopSync = startBackgroundSync();
    const onSynced = () => router.refresh();
    window.addEventListener("aalopp:synced", onSynced);
    return () => {
      stopSync();
      window.removeEventListener("aalopp:synced", onSynced);
    };
  }, [router]);
  return null;
}
