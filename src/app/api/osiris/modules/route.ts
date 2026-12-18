import { NextResponse } from "next/server";
import { getModuleStatus } from "@/assistant/integration/module-dispatcher";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    name: "OSIRIS",
    integration: "module-registry",
    count: getModuleStatus().length,
    modules: getModuleStatus()
  });
}
