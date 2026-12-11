import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { errorResponse } from "@/lib/http";
import { outboundFetch } from "@/lib/network";

export const dynamic = "force-dynamic";

const CACHE_DIR = path.join(
  process.env.GITHUBTREND_DATA_DIR || process.env.REPOTIDE_DATA_DIR || process.env.STARSCOPE_DATA_DIR || path.join(process.cwd(), "data"),
  "image-cache",
);
const MAX_BYTES = 12 * 1024 * 1024;

function cachePath(key: string, suffix: string): string {
  return path.join(CACHE_DIR, `${key}.${suffix}`);
}

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host === "0.0.0.0" || host === "::1") {
    return true;
  }
  if (host === "::" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^169\.254\./.test(host)) return true;
  return false;
}

export async function GET(request: Request) {
  const rawUrl = new URL(request.url).searchParams.get("url");
  if (!rawUrl) return Response.json({ error: "缺少图片地址" }, { status: 400 });

  let target: URL;
  try {
    target = new URL(rawUrl);
  } catch {
    return Response.json({ error: "图片地址格式不正确" }, { status: 400 });
  }
  if (!["http:", "https:"].includes(target.protocol)) {
    return Response.json({ error: "仅支持 HTTP(S) 图片" }, { status: 400 });
  }
  if (isPrivateHostname(target.hostname)) {
    return Response.json({ error: "不允许通过图片代理访问本机或内网地址" }, { status: 400 });
  }

  const key = createHash("sha256").update(target.toString()).digest("hex");
  const dataPath = cachePath(key, "bin");
  const typePath = cachePath(key, "type");
  try {
    const [bytes, type] = await Promise.all([readFile(dataPath), readFile(typePath, "utf8")]);
    return new Response(bytes, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    // Cache miss: fetch and persist below.
  }

  try {
    const response = await outboundFetch(target.toString(), {
      headers: { "User-Agent": "GithubTrend/0.1 (local README image proxy)", Accept: "image/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`图片源返回 HTTP ${response.status}`);
    const contentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) throw new Error("目标地址不是图片");
    const contentLength = Number(response.headers.get("content-length") || "0");
    if (contentLength > MAX_BYTES) throw new Error("图片超过 12 MB 限制");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_BYTES) throw new Error("图片超过 12 MB 限制");

    await mkdir(CACHE_DIR, { recursive: true });
    await Promise.all([writeFile(dataPath, bytes), writeFile(typePath, contentType)]);
    return new Response(bytes, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error, 502);
  }
}
