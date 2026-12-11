import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { TrendingItem } from "../lib/types";

// Keep the test database away from the real data directory. This assignment
// runs before the first dynamic import below resolves lib/db, which reads the
// variable at module scope.
process.env.GITHUBTREND_DATA_DIR = mkdtempSync(path.join(tmpdir(), "githubtrend-cache-"));
const loadDb = () => import("../lib/db");

function item(fullName: string): TrendingItem {
  const [owner, name] = fullName.split("/");
  return {
    fullName, owner, name, description: "", language: "TypeScript",
    stars: 1, forks: 0, gain: 1, avatarUrl: "", url: `https://github.com/${fullName}`,
  };
}

test("finds the newest cached board of another period for the same language", async () => {
  const { cacheTrending, readLatestTrendingCache } = await loadDb();
  cacheTrending("daily", "all", [item("acme/daily")], "2026-01-01T00:00:00.000Z");
  cacheTrending("daily", "rust", [item("acme/rust")], "2026-01-02T00:00:00.000Z");

  const fallback = readLatestTrendingCache("all", "weekly");
  assert.equal(fallback?.period, "daily");
  assert.equal(fallback?.fetchedAt, "2026-01-01T00:00:00.000Z");
  assert.deepEqual(fallback?.items.map((entry) => entry.fullName), ["acme/daily"]);
});

test("keeps languages apart and skips the excluded period", async () => {
  const { readLatestTrendingCache, readTrendingCache } = await loadDb();
  assert.equal(readLatestTrendingCache("rust", "daily"), null);
  assert.equal(readLatestTrendingCache("go", "weekly"), null);
  assert.deepEqual(
    readTrendingCache("daily", "rust")?.items.map((entry) => entry.fullName),
    ["acme/rust"],
  );
});
