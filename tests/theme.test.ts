import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_THEME, isThemeId, THEMES } from "../lib/theme";

test("exposes a complete set of named theme previews", () => {
  assert.equal(THEMES.length, 5);
  assert.equal(new Set(THEMES.map((theme) => theme.id)).size, THEMES.length);
  assert.ok(THEMES.every((theme) => theme.swatches.length === 3));
  assert.ok(THEMES.every((theme) => theme.url.startsWith("https://github.com/")));
});

test("only accepts supported saved theme values", () => {
  assert.equal(isThemeId(DEFAULT_THEME), true);
  assert.equal(isThemeId("github"), true);
  assert.equal(isThemeId("unknown"), false);
  assert.equal(isThemeId(null), false);
});
