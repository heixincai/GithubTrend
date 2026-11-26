import assert from "node:assert/strict";
import { test } from "node:test";
import { splitMarkdown } from "../lib/markdown";

test("does not split short markdown", () => {
  assert.deepEqual(splitMarkdown("# hi\n\nhello", 100), ["# hi\n\nhello"]);
});

test("returns no chunks for blank input", () => {
  assert.deepEqual(splitMarkdown("   \n"), []);
});
