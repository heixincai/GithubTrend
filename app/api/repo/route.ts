import { getOfficialGain, getRepo } from "@/lib/db";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const fullName = new URL(request.url).searchParams.get("repo") || "";
  try {
    const repo = getRepo(fullName);
    if (!repo) return Response.json({ error: "本地尚无该仓库的榜单信息" }, { status: 404 });
    const official = getOfficialGain(fullName);
    return Response.json({ ...repo, officialGain: official.gain, officialPeriod: official.period });
  } catch (error) {
    return errorResponse(error);
  }
}
