import { getProviderConfig } from "@/lib/db";
import { generateOverview } from "@/lib/ai";
import { getReadme } from "@/lib/readme";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      fullName?: string; description?: string; forceRefresh?: boolean;
    };
    if (!body.fullName) return Response.json({ error: "缺少仓库名称" }, { status: 400 });
    const config = getProviderConfig();
    if (config.provider === "openai" && !config.apiKey) {
      return Response.json({ error: "尚未配置 AI", code: "AI_NOT_CONFIGURED" }, { status: 412 });
    }
    const readme = await getReadme(body.fullName);
    const result = await generateOverview(
      body.fullName, body.description || "", readme.content, Boolean(body.forceRefresh)
    );
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
