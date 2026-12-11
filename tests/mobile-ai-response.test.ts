import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aiEndpoint,
  extractAiErrorDetail,
  formatAiHttpError,
  serializeNativeResponseData,
} from "../mobile-app-client/lib/mobile/ai-response";
import { normalizeSettings } from "../mobile-app-client/lib/mobile/settings";

test("keeps a complete OpenAI-compatible endpoint", () => {
  assert.equal(
    aiEndpoint("https://api.example.com/v1/chat/completions", "/chat/completions"),
    "https://api.example.com/v1/chat/completions",
  );
});

test("appends the chat path to an API base URL", () => {
  assert.equal(
    aiEndpoint(" https://api.example.com/v1/ ", "/chat/completions"),
    "https://api.example.com/v1/chat/completions",
  );
});

test("keeps a complete Ollama chat endpoint", () => {
  assert.equal(
    aiEndpoint("http://192.168.1.8:11434/api/chat", "/api/chat"),
    "http://192.168.1.8:11434/api/chat",
  );
});

test("serializes object responses from native HTTP", () => {
  assert.equal(
    serializeNativeResponseData({ error: { message: "invalid key" } }),
    '{"error":{"message":"invalid key"}}',
  );
});

test("extracts provider authentication details", () => {
  const details = JSON.stringify({
    error: {
      message: "Incorrect API key provided: sk-test",
      type: "invalid_request_error",
      code: "invalid_api_key",
    },
  });
  assert.equal(
    extractAiErrorDetail(details),
    "Incorrect API key provided: sk-test（代码 invalid_api_key）",
  );
});

test("formats a useful 401 message instead of object Object", () => {
  const message = formatAiHttpError(401, '{"error":{"message":"Invalid token"}}');
  assert.match(message, /AI 认证失败（HTTP 401）/);
  assert.match(message, /服务端信息：Invalid token/);
  assert.doesNotMatch(message, /object Object/);
});

test("removes an accidentally pasted Bearer prefix", () => {
  const settings = normalizeSettings({
    provider: "openai",
    baseUrl: "https://api.example.com/v1",
    model: "example-model",
    apiKey: "  Bearer sk-secret  ",
    githubToken: "",
    hasApiKey: true,
    hasGithubToken: false,
    aiConfigured: true,
    proxyUrl: "",
    proxyAuto: false,
  });
  assert.equal(settings.apiKey, "sk-secret");
});
