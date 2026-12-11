import { createHash } from "node:crypto";
import { getProviderConfig, readReadme, saveReadme } from "./db";
import { outboundFetch } from "./network";
import type { ReadmeResult } from "./types";

const README_TTL_MS = 24 * 60 * 60 * 1000;

function hash(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

export async function getReadme(fullName: string, forceRefresh = false): Promise<ReadmeResult> {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName)) {
    throw new Error("仓库名称格式不正确");
  }
  const cached = readReadme(fullName);
  const age = cached ? Date.now() - new Date(cached.fetchedAt).getTime() : Infinity;
  if (cached && !forceRefresh && age < README_TTL_MS) {
    return {
      fullName, content: cached.content, sourceUrl: cached.sourceUrl, sha: cached.sha,
      fetchedAt: cached.fetchedAt, stale: false,
    };
  }

  const token = getProviderConfig().githubToken;
  try {
    const response = await outboundFetch(`https://api.github.com/repos/${fullName}/readme`, {
      headers: {
        Accept: "application/vnd.github.raw+json",
        "User-Agent": "GithubTrend/0.1",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`GitHub README 返回 HTTP ${response.status}`);
    const content = await response.text();
    if (!content.trim()) throw new Error("该仓库没有可读取的 README");
    const fetchedAt = new Date().toISOString();
    const sha = hash(content);
    const sourceUrl = `https://github.com/${fullName}`;
    saveReadme(fullName, content, sha, sourceUrl, fetchedAt);
    return { fullName, content, sourceUrl, sha, fetchedAt, stale: false };
  } catch (error) {
    if (cached) {
      return {
        fullName, content: cached.content, sourceUrl: cached.sourceUrl, sha: cached.sha,
        fetchedAt: cached.fetchedAt, stale: true,
      };
    }
    throw error;
  }
}
