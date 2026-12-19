import { notFound } from "next/navigation";
import { HomeDashboard } from "@/components/HomeDashboard";
import { loadHomeProps } from "@/app/page";
import { requireFamilyUser } from "@/lib/auth";

export default async function ChoosePage({ params }: PageProps<"/choose/[studentId]">) {
  await requireFamilyUser();
  const { studentId } = await params;
  const props = await loadHomeProps(studentId);
  if (!props || props.student.id !== studentId) notFound();
  return <HomeDashboard {...props} />;
}
