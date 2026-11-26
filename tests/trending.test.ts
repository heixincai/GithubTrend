import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTrendingHtml } from "../lib/trending";
import { splitMarkdown } from "../lib/markdown";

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
