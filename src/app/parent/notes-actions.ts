"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireFamilyUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isParentUnlocked } from "@/lib/parent-session";

async function requireUnlockedParent() {
  const user = await requireFamilyUser();
  if (!(await isParentUnlocked())) redirect("/parent");
  return user;
}

export async function addNote(formData: FormData) {
  const user = await requireUnlockedParent();
  const studentId = String(formData.get("studentId") ?? "");
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  if (!body || !(await db.student.findUnique({ where: { id: studentId } }))) redirect(`/parent?view=notes&studentId=${encodeURIComponent(studentId)}`);
  await db.parentNote.create({ data: { studentId, body, authorEmail: user.email ?? "unknown" } });
  revalidatePath("/parent");
  redirect(`/parent?view=notes&studentId=${encodeURIComponent(studentId)}`);
}

export async function deleteNote(formData: FormData) {
  await requireUnlockedParent();
  const id = String(formData.get("id") ?? "");
  const studentId = String(formData.get("studentId") ?? "");
  await db.parentNote.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
  revalidatePath("/parent");
  const suffix = studentId ? `&studentId=${encodeURIComponent(studentId)}` : "";
  redirect(`/parent?view=notes${suffix}`);
}

export async function addStudent(formData: FormData) {
  await requireUnlockedParent();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const avatar = String(formData.get("avatar") ?? "🧩").trim().slice(0, 16) || "🧩";
  if (!name) redirect("/parent");
  const created = await db.student.create({ data: { name, avatar } });
  revalidatePath("/");
  revalidatePath("/parent");
  redirect(`/parent?studentId=${encodeURIComponent(created.id)}`);
}
