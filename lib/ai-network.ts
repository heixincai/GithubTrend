import { EnvHttpProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";

const globalForAi = globalThis as unknown as {
  githubTrendAiDispatcher?: Dispatcher;
  githubTrendProxyKey?: string;
};

function proxyEnvironmentKey(): string {
  return [
    process.env.HTTPS_PROXY,
    process.env.https_proxy,
    process.env.HTTP_PROXY,
    process.env.http_proxy,
    process.env.NO_PROXY,
    process.env.no_proxy,
  ].join("\0");
}

function aiFetchDispatcher(): Dispatcher | undefined {
  const proxyKey = proxyEnvironmentKey();
  if (!proxyKey.replace(/\0/g, "")) return undefined;
  if (globalForAi.githubTrendAiDispatcher && globalForAi.githubTrendProxyKey === proxyKey) {
    return globalForAi.githubTrendAiDispatcher;
  }
  globalForAi.githubTrendProxyKey = proxyKey;
  globalForAi.githubTrendAiDispatcher = new EnvHttpProxyAgent();
  return globalForAi.githubTrendAiDispatcher;
}

interface AiFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

export function aiFetch(input: string, init: AiFetchInit): Promise<Response> {
  const dispatcher = aiFetchDispatcher();
  if (dispatcher) return undiciFetch(input, { ...init, dispatcher }) as unknown as Promise<Response>;
  return fetch(input, init);
}

export function describeNetworkError(error: unknown, targetUrl: string): string {
  const host = new URL(targetUrl).host;
  const cause = error instanceof Error && "cause" in error ? error.cause : undefined;
  const causeCode = cause && typeof cause === "object" && "code" in cause
    ? String((cause as { code?: unknown }).code)
    : "";
  const name = error instanceof Error ? error.name : "";

  if (name === "TimeoutError" || name === "AbortError" || causeCode === "UND_ERR_CONNECT_TIMEOUT") {
    return `无法连接 AI 服务（${host}）：连接超时。请检查网络、代理或 Base URL。`;
  }
  if (causeCode === "ENOTFOUND" || causeCode === "EAI_AGAIN") {
    return `无法连接 AI 服务（${host}）：域名解析失败。请检查 DNS、网络或 Base URL。`;
  }
  if (causeCode === "ECONNREFUSED") {
    return `无法连接 AI 服务（${host}）：连接被拒绝。请检查网络、代理或 Base URL。`;
  }
  if (causeCode === "ECONNRESET" || causeCode === "EPIPE") {
    return `无法连接 AI 服务（${host}）：连接被中断。请检查网络、代理或 Base URL。`;
  }
  if (error instanceof TypeError && error.message === "fetch failed") {
    return `无法连接 AI 服务（${host}）：网络请求失败。请检查网络、代理或 Base URL。`;
  }
  return error instanceof Error ? error.message : "AI 网络请求失败";
}
