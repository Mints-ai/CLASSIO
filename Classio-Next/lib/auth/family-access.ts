import { enabledFamilyModules } from "../supabase/config";
import { createSupabaseServerClient } from "../supabase/server";

export async function familyPortalAvailable() {
  if (!enabledFamilyModules().length) return false;
  try {
    const db = await createSupabaseServerClient();
    const pilot = await db.rpc("is_staff_only_pilot_mode");
    return !pilot.error && pilot.data === false;
  } catch {
    return false;
  }
}
