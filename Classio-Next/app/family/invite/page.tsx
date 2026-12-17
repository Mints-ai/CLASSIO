import { redirect } from "next/navigation";
import { familyOnboardingEnabled, getAuthMode } from "../../../lib/supabase/config";
import { familyPortalAvailable } from "../../../lib/auth/family-access";
import InviteClient from "./invite-client";

export const dynamic = "force-dynamic";

export default async function FamilyInvitePage() {
  if (getAuthMode() !== "supabase" || !familyOnboardingEnabled() || !(await familyPortalAvailable())) {
    redirect("/login?error=family_unavailable");
  }
  return <InviteClient />;
}
