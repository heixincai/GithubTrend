import { getProviderConfig } from "@/lib/db";
import { translateReadme } from "@/lib/ai";
import { getReadme } from "@/lib/readme";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { fullName?: string };
    if (!body.fullName) return Response.json({ error: "缺少仓库名称" }, { status: 400 });
    const config = getProviderConfig();
    if (config.provider === "openai" && !config.apiKey) {
      return Response.json({ error: "尚未配置 AI", code: "AI_NOT_CONFIGURED" }, { status: 412 });
    }
    const readme = await getReadme(body.fullName);
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of translateReadme(
            body.fullName!, readme.content, readme.sha, request.signal
          )) {
            controller.enqueue(encoder.encode(JSON.stringify({ type: "chunk", content: chunk }) + "\n"));
          }
          controller.enqueue(encoder.encode(JSON.stringify({ type: "done" }) + "\n"));
        } catch (error) {
          const message = error instanceof Error ? error.message : "翻译失败";
          controller.enqueue(encoder.encode(JSON.stringify({ type: "error", error: message }) + "\n"));
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
