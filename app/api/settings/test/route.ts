import { chat } from "@/lib/ai";
import { getProviderConfig } from "@/lib/db";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      provider?: "openai" | "ollama"; baseUrl?: string; model?: string; apiKey?: string;
    };
    if (body.provider && !["openai", "ollama"].includes(body.provider)) {
      return Response.json({ error: "不支持的 AI 提供方" }, { status: 400 });
    }
    const stored = getProviderConfig();
    const config = {
      ...stored,
      provider: body.provider || stored.provider,
      baseUrl: body.baseUrl?.trim() || stored.baseUrl,
      model: body.model?.trim() || stored.model,
      apiKey: body.apiKey?.trim() || stored.apiKey,
    };
    const answer = await chat(config, [
      { role: "system", content: "You are a connection tester. Reply with exactly: OK" },
      { role: "user", content: "Connection test" },
    ]);
    return Response.json({ ok: true, answer: answer.slice(0, 100) });
  } catch (error) {
    return errorResponse(error, 502);
  }
}
