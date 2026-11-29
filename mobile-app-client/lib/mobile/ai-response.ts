export function aiEndpoint(baseUrl: string, path: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  const target = path.replace(/^\/+/, "");
  try {
    const url = new URL(normalized);
    const pathname = url.pathname.replace(/\/+$/, "");
    if (pathname.endsWith(`/${target}`)) return url.toString();
    url.pathname = `${pathname}/${target}`;
    return url.toString();
  } catch {
    return `${normalized}/${target}`;
  }
}

export function serializeNativeResponseData(data: unknown): string {
  if (typeof data === "string") return data;
  if (data == null) return "";
  if (typeof data === "object") {
    try {
      return JSON.stringify(data);
    } catch {
      return String(data);
    }
  }
  return String(data);
}

interface ExtractedError {
  message: string;
  code: string;
}

function extractStructuredError(value: unknown, depth = 0): ExtractedError {
  if (depth > 4 || value == null) return { message: "", code: "" };
  if (typeof value === "string") return { message: value.trim(), code: "" };
  if (Array.isArray(value)) {
    for (const item of value) {
      const extracted = extractStructuredError(item, depth + 1);
      if (extracted.message) return extracted;
    }
    return { message: "", code: "" };
  }
  if (typeof value !== "object") return { message: String(value), code: "" };

  const record = value as Record<string, unknown>;
  const code = typeof record.code === "string" || typeof record.code === "number"
    ? String(record.code)
    : "";
  const messageKeys = ["message", "msg", "detail", "error_description", "description"];
  for (const key of messageKeys) {
    const candidate = record[key];
    if (typeof candidate === "string" && candidate.trim()) {
      return { message: candidate.trim(), code };
    }
  }
  for (const key of ["error", "data", "response"]) {
    if (key in record) {
      const extracted = extractStructuredError(record[key], depth + 1);
      if (extracted.message) {
        return { message: extracted.message, code: extracted.code || code };
      }
    }
  }
  return { message: "", code };
}

export function extractAiErrorDetail(details: string): string {
  const raw = details.trim();
  if (!raw) return "";
  try {
    const extracted = extractStructuredError(JSON.parse(raw));
    if (extracted.message) {
      return extracted.code && !extracted.message.includes(extracted.code)
        ? `${extracted.message}（代码 ${extracted.code}）`
        : extracted.message;
    }
  } catch {
    // Plain-text responses are shown as-is.
  }
  return raw.replace(/^["']|["']$/g, "").slice(0, 300);
}

export function formatAiHttpError(status: number, details: string): string {
  const detail = extractAiErrorDetail(details);
  const suffix = detail ? ` 服务端信息：${detail}` : "";
  if (status === 401) {
    return `AI 认证失败（HTTP 401）：API Key 无效、已过期，或与当前 Base URL 不属于同一服务。请检查 Key 是否完整，且不要重复填写“Bearer”。${suffix}`;
  }
  if (status === 403) {
    return `AI 访问被拒绝（HTTP 403）：API Key 没有使用该模型或接口的权限。${suffix}`;
  }
  if (status === 404) {
    return `AI 接口或模型不存在（HTTP 404）：请检查 Base URL 和模型名称。${suffix}`;
  }
  if (status === 429) {
    return `AI 请求过于频繁或额度不足（HTTP 429）：请稍后重试并检查账户余额。${suffix}`;
  }
  return `AI 请求失败（HTTP ${status}）${detail ? `：${detail}` : ""}`;
}
