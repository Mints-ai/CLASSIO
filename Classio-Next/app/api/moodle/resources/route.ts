import { json } from "../../../../lib/http";

export function GET() {
  return json({ state: "needs_setup" });
}
