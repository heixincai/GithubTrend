import assert from "node:assert/strict";
import { test } from "node:test";
import { describeNetworkError } from "../lib/ai-network";

function errorWithCause(code: string): TypeError {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(code), { code }) });
}

test("explains a refused AI connection", () => {
  assert.equal(
    describeNetworkError(errorWithCause("ECONNREFUSED"), "https://api.openai.com/v1/chat/completions"),
    "无法连接 AI 服务（api.openai.com）：连接被拒绝。请检查网络、代理或 Base URL。",
  );
});

test("explains a DNS failure", () => {
  assert.equal(
    describeNetworkError(errorWithCause("ENOTFOUND"), "https://example.test/v1/chat/completions"),
    "无法连接 AI 服务（example.test）：域名解析失败。请检查 DNS、网络或 Base URL。",
  );
});

test("replaces generic undici fetch failure", () => {
  assert.equal(
    describeNetworkError(new TypeError("fetch failed"), "http://127.0.0.1:11434/api/chat"),
    "无法连接 AI 服务（127.0.0.1:11434）：网络请求失败。请检查网络、代理或 Base URL。",
  );
});
