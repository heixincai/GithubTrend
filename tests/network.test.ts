import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

// Keep the test database away from the real data directory.
process.env.GITHUBTREND_DATA_DIR = mkdtempSync(path.join(tmpdir(), "githubtrend-network-"));

const load = () => import("../lib/network");
const loadDb = () => import("../lib/db");

function fakeProxy(): Promise<{ server: Server; url: string; close: () => Promise<void> }> {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/plain" });
    response.end("via-proxy");
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      assert.ok(address && typeof address === "object");
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}`,
        close: () => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()); }),
      });
    });
  });
}

test("normalizes proxy addresses", async () => {
  const { normalizeProxyUrl } = await load();
  assert.equal(normalizeProxyUrl(" 127.0.0.1:7890 "), "http://127.0.0.1:7890");
  assert.equal(normalizeProxyUrl("http://127.0.0.1:7890/"), "http://127.0.0.1:7890");
  assert.equal(normalizeProxyUrl("socks5://127.0.0.1:1080"), null);
  assert.equal(normalizeProxyUrl("not a url"), null);
  assert.equal(normalizeProxyUrl(""), null);
  assert.equal(normalizeProxyUrl(null), null);
});

test("reads the error code at the end of a cause chain", async () => {
  const { networkErrorCode } = await load();
  const error = new TypeError("fetch failed", {
    cause: new Error("read ECONNRESET", { cause: { code: "ECONNRESET" } }),
  });
  assert.equal(networkErrorCode(error), "ECONNRESET");
  assert.equal(networkErrorCode(new DOMException("aborted", "TimeoutError")), "TimeoutError");
});

test("explains why a GitHub request could not connect", async () => {
  const { describeOutboundError } = await load();
  const target = "https://github.com/trending?since=daily";
  const reset = new TypeError("fetch failed", {
    cause: new Error("read ECONNRESET", { cause: { code: "ECONNRESET" } }),
  });
  assert.match(describeOutboundError(reset, target), /连接 github\.com 被中断.*代理/s);
  assert.match(describeOutboundError(new DOMException("aborted", "TimeoutError"), target), /连接 github\.com 超时/);
  assert.match(describeOutboundError(new Error("GitHub Trending 返回 HTTP 404"), target), /HTTP 404/);
});

test("detects a local proxy that answers on behalf of GitHub", async () => {
  const network = await load();
  const proxy = await fakeProxy();
  try {
    const found = await network.detectLocalProxy({
      candidates: ["http://127.0.0.1:1", proxy.url],
      probeTarget: "http://probe.invalid/",
    });
    assert.equal(found, proxy.url);
  } finally {
    await proxy.close();
  }
});

test("falls back to a detected local proxy when the direct connection is refused", async () => {
  const network = await load();
  const proxy = await fakeProxy();
  try {
    const response = await network.outboundFetch(
      "http://target.invalid/board",
      { headers: { Accept: "text/plain" } },
      { candidates: [proxy.url], probeTarget: "http://probe.invalid/" }
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "via-proxy");
    assert.deepEqual((await loadDb()).getProxyConfig(), { url: proxy.url, auto: true });
  } finally {
    await proxy.close();
  }
});

test("drops an auto-detected proxy that is no longer running", async () => {
  const network = await load();
  const proxy = await fakeProxy();
  const { getProxyConfig, saveProxyConfig } = await loadDb();
  saveProxyConfig(proxy.url, true);
  try {
    await assert.rejects(
      network.outboundFetch("http://target.invalid/board", {}, { candidates: [], probeTarget: "http://probe.invalid/" }),
      /target\.invalid/
    );
    assert.equal(getProxyConfig(), null);
  } finally {
    await proxy.close();
  }
});