import assert from "node:assert/strict";
import { test } from "node:test";
import {
  boardKey, describeBoardError, mergeBoard, mergeOverviewCache, requestBoard,
} from "../lib/dashboard";
import { parseTrendingHtml } from "../lib/trending";
import { splitMarkdown } from "../lib/markdown";
import type { TrendingResponse } from "../lib/types";

const fixture = `
<article class="Box-row">
  <h2><a href="/alice/project">alice / project</a></h2>
  <p class="col-9">A useful project description.</p>
  <span itemprop="programmingLanguage">TypeScript</span>
  <a href="/alice/project/stargazers">12,345</a>
  <a href="/alice/project/forks">678</a>
  <span class="d-inline-block float-sm-right">1,234 stars today</span>
</article>`;

test("parses trending cards", () => {
  const items = parseTrendingHtml(fixture);
  assert.equal(items.length, 1);
  assert.deepEqual(
    { ...items[0], avatarUrl: undefined },
    {
      fullName: "alice/project", owner: "alice", name: "project",
      description: "A useful project description.", language: "TypeScript",
      stars: 12345, forks: 678, gain: 1234, avatarUrl: undefined,
      url: "https://github.com/alice/project",
    }
  );
});

test("splits markdown without losing content", () => {
  const input = "# Heading\n\nFirst paragraph.\n\n## Second\n\nSecond paragraph.";
  const chunks = splitMarkdown(input, 35);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join("").replace(/\s/g, ""), input.replace(/\s/g, ""));
});

test("keeps each period in an independent board cache", () => {
  const dailyKey = boardKey("daily", "all");
  const weeklyKey = boardKey("weekly", "all");
  const response: TrendingResponse = {
    items: [], period: "weekly", language: "all", fetchedAt: "now",
    stale: false, source: "github-trending",
  };
  const boards = mergeBoard({ [dailyKey]: { ...response, period: "daily" } }, weeklyKey, response);
  assert.equal(boards[dailyKey].period, "daily");
  assert.equal(boards[weeklyKey].period, "weekly");
});

test("merges overviews returned with a board response", () => {
  const key = boardKey("daily", "all");
  const response: TrendingResponse = {
    items: [], period: "daily", language: "all", fetchedAt: "now",
    stale: false, source: "github-trending", overviews: { "new/repo": "新概览" },
  };
  const boards = mergeBoard({
    [key]: { ...response, overviews: { "old/repo": "旧概览" } },
  }, key, response);
  assert.deepEqual(boards[key].overviews, { "old/repo": "旧概览", "new/repo": "新概览" });
  assert.deepEqual(
    mergeOverviewCache({ "old/repo": "旧概览" }, response.overviews),
    { "old/repo": "旧概览", "new/repo": "新概览" },
  );
});

test("retries a board request once before reporting an error", async () => {
  const urls: string[] = [];
  let calls = 0;
  const fetcher = async (url: string) => {
    urls.push(url);
    calls += 1;
    if (calls === 1) throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify({ items: [], period: "weekly", language: "all", fetchedAt: "now", stale: false, source: "github-trending" }), { status: 200 });
  };
  const payload = await requestBoard(fetcher, "weekly", "all", false, { delayMs: 1 });
  assert.equal(calls, 2);
  assert.equal(payload.period, "weekly");
  assert.equal(urls[0], "/api/trending?period=weekly&language=all");
  assert.equal(urls[1], urls[0]);
});

test("reports the request URL and reason after the retry also fails", async () => {
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: "GitHub Trending 返回 HTTP 429" }), { status: 502 });
  };
  await assert.rejects(
    requestBoard(fetcher, "weekly", "all", true, { delayMs: 1 }),
    /GitHub Trending 返回 HTTP 429/,
  );
  assert.equal(calls, 2);
});

test("names a dead local server instead of echoing Failed to fetch", () => {
  assert.equal(
    describeBoardError(new TypeError("Failed to fetch")),
    "无法连接 GithubTrend 服务，请确认本地服务仍在运行",
  );
  assert.equal(describeBoardError(new Error("GitHub Trending 返回 HTTP 500")), "GitHub Trending 返回 HTTP 500");
  assert.equal(describeBoardError("boom"), "榜单加载失败");
});
