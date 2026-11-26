import { getTrending } from "@/lib/trending";
import { getLatestOverviews } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import type { Period } from "@/lib/types";

export const dynamic = "force-dynamic";

function parsePeriod(value: string | null): Period {
  return value === "weekly" || value === "monthly" ? value : "daily";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const period = parsePeriod(url.searchParams.get("period"));
  const language = url.searchParams.get("language") || "all";
  const force = url.searchParams.get("refresh") === "1";
  try {
    const result = await getTrending(period, language, force);
    const overviews = getLatestOverviews(result.items.map((item) => item.fullName));
    return Response.json({ ...result, overviews }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error, 502);
  }
}
