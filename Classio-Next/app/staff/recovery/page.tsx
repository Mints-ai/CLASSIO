import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthMode } from "../../../lib/supabase/config";
import RecoveryForm from "./recovery-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Staff password recovery | CLASSIO", referrer: "no-referrer" };

export default async function StaffRecoveryPage({ searchParams }: { searchParams: Promise<{ invalid?: string }> }) {
  if (getAuthMode() !== "supabase") redirect("/login");
  const { invalid } = await searchParams;
  return <RecoveryForm invalidLink={invalid === "1"} />;
}
