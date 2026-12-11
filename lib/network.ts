import { EnvHttpProxyAgent, ProxyAgent, fetch as undiciFetch, type Dispatcher } from "undici";
import { getProxyConfig, saveProxyConfig } from "./db";

export interface OutboundInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  redirect?: "follow" | "manual" | "error";
  signal?: AbortSignal;
  cache?: "default" | "no-store" | "reload";
}

interface ProbeOptions {
  candidates?: string[];
  probeTarget?: string;
}

const LOCAL_PROXY_CANDIDATES = [7890, 7897, 7891, 1080, 10808, 10809, 8118].map(
  (port) => `http://127.0.0.1:${port}`
);
const DEFAULT_PROBE_TARGET = "https://github.com/";
const PROBE_TIMEOUT_MS = 5_000;
const PROBE_RETRY_MS = 10 * 60 * 1000;
const RETRY_TIMEOUT_MS = 25_000;

const RETRYABLE_CODES = new Set([
  "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE", "ENOTFOUND", "EAI_AGAIN",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT",
  "TimeoutError", "AbortError",
]);
const PROXY_DOWN_CODES = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

interface Runtime {
  githubTrendProxyAgents?: Map<string, Dispatcher>;
  githubTrendEnvDispatcher?: { key: string; dispatcher: Dispatcher };
  githubTrendProxyProbe?: { key: string; at: number; promise: Promise<string | null> };
}

const runtime = globalThis as unknown as Runtime;

export function normalizeProxyUrl(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
    ? value
    : /^[a-z0-9.-]+:\d+$/i.test(value)
      ? `http://${value}`
      : value;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function networkErrorCode(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth += 1) {
    const node = current as { code?: unknown; cause?: unknown };
    if (node.code) return String(node.code);
    current = node.cause;
  }
  return error && typeof error === "object" && "name" in error && typeof error.name === "string"
    ? error.name
    : "";
}

export function describeOutboundError(error: unknown, targetUrl: string): string {
  let host = targetUrl;
  try {
    host = new URL(targetUrl).host;
  } catch {
    // Keep the raw target when it is not a valid URL.
  }
  const code = networkErrorCode(error);
  if (["TimeoutError", "AbortError", "ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"].includes(code)) {
    return `连接 ${host} 超时：当前网络无法直连，请启动代理软件，或在设置中填写代理地址（如 http://127.0.0.1:7890）。`;
  }
  if (["ECONNRESET", "EPIPE", "UND_ERR_SOCKET"].includes(code)) {
    return `连接 ${host} 被中断：当前网络无法直连，请启动代理软件，或在设置中填写代理地址（如 http://127.0.0.1:7890）。`;
  }
  if (code === "ECONNREFUSED") {
    return `连接 ${host} 被拒绝：请检查代理地址是否正确、代理软件是否已启动。`;
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return `域名解析失败（${host}）：请检查网络或 DNS。`;
  }
  return error instanceof Error ? error.message : "网络请求失败";
}

function proxyKey(): string {
  return [
    process.env.HTTPS_PROXY, process.env.https_proxy, process.env.HTTP_PROXY,
    process.env.http_proxy, process.env.NO_PROXY, process.env.no_proxy,
  ].join("\0");
}

function envProxyDispatcher(): Dispatcher | undefined {
  const key = proxyKey();
  if (!key.replace(/\0/g, "")) return undefined;
  if (runtime.githubTrendEnvDispatcher?.key === key) return runtime.githubTrendEnvDispatcher.dispatcher;
  const dispatcher = new EnvHttpProxyAgent();
  runtime.githubTrendEnvDispatcher = { key, dispatcher };
  return dispatcher;
}

function proxyDispatcher(proxyUrl: string): Dispatcher {
  runtime.githubTrendProxyAgents ??= new Map();
  const existing = runtime.githubTrendProxyAgents.get(proxyUrl);
  if (existing) return existing;
  const dispatcher = new ProxyAgent(proxyUrl);
  runtime.githubTrendProxyAgents.set(proxyUrl, dispatcher);
  return dispatcher;
}

async function fetchWithDispatcher(
  input: string, init: OutboundInit, dispatcher: Dispatcher | undefined
): Promise<Response> {
  const request = { ...init, ...(dispatcher ? { dispatcher } : {}) };
  return undiciFetch(input, request) as unknown as Promise<Response>;
}

function retryInit(init: OutboundInit): OutboundInit {
  return init.signal?.aborted ? { ...init, signal: AbortSignal.timeout(RETRY_TIMEOUT_MS) } : init;
}

async function probeProxy(proxyUrl: string, probeTarget: string): Promise<string | null> {
  const dispatcher = new ProxyAgent(proxyUrl);
  try {
    const response = await undiciFetch(probeTarget, {
      method: "HEAD",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      dispatcher,
    });
    await response.body?.cancel();
    return proxyUrl;
  } catch {
    return null;
  } finally {
    void dispatcher.close();
  }
}

function forgetProbe(): void {
  runtime.githubTrendProxyProbe = undefined;
}

export function detectLocalProxy(options: ProbeOptions = {}): Promise<string | null> {
  const candidates = options.candidates ?? LOCAL_PROXY_CANDIDATES;
  const probeTarget = options.probeTarget ?? DEFAULT_PROBE_TARGET;
  const key = `${probeTarget}\n${candidates.join("\n")}`;
  const now = Date.now();
  const cached = runtime.githubTrendProxyProbe;
  if (cached && cached.key === key && now - cached.at < PROBE_RETRY_MS) return cached.promise;
  const promise = (async () => {
    const results = await Promise.all(candidates.map((candidate) => probeProxy(candidate, probeTarget)));
    return results.find((result): result is string => result !== null) ?? null;
  })();
  runtime.githubTrendProxyProbe = { key, at: now, promise };
  return promise;
}

function failed(error: unknown, targetUrl: string): Error {
  if (error instanceof Error && error.message !== "fetch failed") return error;
  return new Error(describeOutboundError(error, targetUrl), { cause: error });
}

/**
 * Outbound request to GitHub and other public hosts. Uses the proxy saved in
 * settings, then HTTP(S)_PROXY, then a direct connection; when the direct
 * connection cannot be established it probes well-known local proxy ports once
 * and remembers the first one that tunnels to GitHub.
 */
export async function outboundFetch(
  input: string, init: OutboundInit = {}, probe: ProbeOptions = {}
): Promise<Response> {
  const configured = getProxyConfig();
  if (configured) {
    try {
      return await fetchWithDispatcher(input, init, proxyDispatcher(configured.url));
    } catch (error) {
      // A previously auto-detected local proxy that is no longer running falls
      // back to a direct connection instead of breaking every request.
      if (!(configured.auto && PROXY_DOWN_CODES.has(networkErrorCode(error)))) throw failed(error, input);
      saveProxyConfig("", false);
      forgetProbe();
    }
  }

  const environment = envProxyDispatcher();
  if (environment) {
    try {
      return await fetchWithDispatcher(input, init, environment);
    } catch (error) {
      throw failed(error, input);
    }
  }

  try {
    return await fetchWithDispatcher(input, init, undefined);
  } catch (error) {
    if (!RETRYABLE_CODES.has(networkErrorCode(error))) throw failed(error, input);
    const detected = await detectLocalProxy(probe);
    if (!detected) throw failed(error, input);
    saveProxyConfig(detected, true);
    try {
      return await fetchWithDispatcher(input, retryInit(init), proxyDispatcher(detected));
    } catch (retryError) {
      forgetProbe();
      throw failed(retryError, input);
    }
  }
}