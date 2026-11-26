import { getPublicSettings, saveProviderConfig } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import type { AIProvider } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(getPublicSettings());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      provider?: AIProvider; baseUrl?: string; model?: string; apiKey?: string;
      githubToken?: string; clearApiKey?: boolean; clearGithubToken?: boolean;
    };
    if (body.provider && !["openai", "ollama"].includes(body.provider)) {
      return Response.json({ error: "不支持的 AI 提供方" }, { status: 400 });
    }
    saveProviderConfig(body);
    return Response.json(getPublicSettings());
  } catch (error) {
    return errorResponse(error);
  }
}
