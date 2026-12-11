import { getPublicSettings, saveProviderConfig, saveProxyConfig } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { normalizeProxyUrl } from "@/lib/network";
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
      proxyUrl?: string; proxyAuto?: boolean;
    };
    if (body.provider && !["openai", "ollama"].includes(body.provider)) {
      return Response.json({ error: "不支持的 AI 提供方" }, { status: 400 });
    }
    if (body.proxyUrl !== undefined) {
      const proxyUrl = normalizeProxyUrl(body.proxyUrl);
      if (!proxyUrl) {
        return Response.json({ error: "代理地址格式不正确，示例：http://127.0.0.1:7890" }, { status: 400 });
      }
      saveProxyConfig(proxyUrl, Boolean(body.proxyAuto));
    }
    saveProviderConfig(body);
    return Response.json(getPublicSettings());
  } catch (error) {
    return errorResponse(error);
  }
}
