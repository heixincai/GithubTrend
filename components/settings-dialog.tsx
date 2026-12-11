"use client";

import { useState } from "react";
import { CloseIcon, SparkIcon } from "./icons";
import type { AIProvider, PublicSettings } from "@/lib/types";

interface Props {
  settings: PublicSettings | null;
  onClose: () => void;
  onSaved: (settings: PublicSettings) => void;
}

const PRESETS: Record<AIProvider, { baseUrl: string; model: string }> = {
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
  ollama: { baseUrl: "http://127.0.0.1:11434", model: "qwen2.5:7b" },
};

export function SettingsDialog({ settings, onClose, onSaved }: Props) {
  const [provider, setProvider] = useState<AIProvider>(settings?.provider || "openai");
  const [baseUrl, setBaseUrl] = useState(settings?.baseUrl || PRESETS[settings?.provider || "openai"].baseUrl);
  const [model, setModel] = useState(settings?.model || PRESETS[settings?.provider || "openai"].model);
  const [apiKey, setApiKey] = useState("");
  const [githubToken, setGithubToken] = useState("");
  const [proxyUrl, setProxyUrl] = useState(settings?.proxyUrl || "");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"info" | "success" | "error">("info");

  function changeProvider(next: AIProvider) {
    setProvider(next);
    setBaseUrl(PRESETS[next].baseUrl);
    setModel(PRESETS[next].model);
    setMessage("");
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider, baseUrl, model,
          ...(apiKey ? { apiKey } : {}),
          ...(githubToken ? { githubToken } : {}),
          // Only send a proxy the user changed, so an auto-detected one keeps its fallback.
          ...(proxyUrl.trim() !== (settings?.proxyUrl || "") ? { proxyUrl: proxyUrl.trim() } : {}),
        }),
      });
      const payload = (await response.json()) as PublicSettings & { error?: string };
      if (!response.ok) throw new Error(payload.error || "保存失败");
      onSaved(payload);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败");
      setMessageKind("error");
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    setMessage("");
    try {
      const response = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, baseUrl, model, ...(apiKey ? { apiKey } : {}) }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "连接失败");
      setMessage("连接成功，AI 服务可以正常响应。");
      setMessageKind("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "连接失败");
      setMessageKind("error");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-heading">
          <div><p className="eyebrow">LOCAL SETTINGS</p><h2 id="settings-title">连接你的 AI</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="关闭"><CloseIcon /></button>
        </div>
        <p className="modal-intro">GithubTrend 只在本机运行。密钥保存在本地 SQLite 中，服务端不会把它返回给浏览器。</p>

        <div className="provider-switch">
          <button className={provider === "openai" ? "active" : ""} onClick={() => changeProvider("openai")}>
            <strong>OpenAI-compatible</strong><small>OpenAI、DeepSeek、硅基流动等</small>
          </button>
          <button className={provider === "ollama" ? "active" : ""} onClick={() => changeProvider("ollama")}>
            <strong>Ollama</strong><small>本机模型，无需 API Key</small>
          </button>
        </div>

        <div className="form-grid">
          <label><span>Base URL</span><input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder={PRESETS[provider].baseUrl} /></label>
          <label><span>模型</span><input value={model} onChange={(event) => setModel(event.target.value)} placeholder={PRESETS[provider].model} /></label>
          {provider === "openai" && (
            <label className="full"><span>API Key {settings?.hasApiKey && <em>已保存，留空则不修改</em>}</span>
              <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={settings?.hasApiKey ? "••••••••" : "sk-..."} autoComplete="off" />
            </label>
          )}
          <label className="full"><span>GitHub Token（可选，提高 API 限额）{settings?.hasGithubToken && <em>已保存</em>}</span>
            <input type="password" value={githubToken} onChange={(event) => setGithubToken(event.target.value)} placeholder="ghp_... 或 github_pat_..." autoComplete="off" />
          </label>
          <label className="full"><span>GitHub 代理地址（可选）{settings?.proxyAuto && <em>直连失败时已自动检测</em>}</span>
            <input value={proxyUrl} onChange={(event) => setProxyUrl(event.target.value)} placeholder="留空则直连；直连失败时自动探测本机代理，如 http://127.0.0.1:7890" autoComplete="off" />
          </label>
        </div>

        {message && <p className={`form-message ${messageKind}`}>{message}</p>}
        <div className="modal-actions">
          <button className="quiet-button" onClick={() => void testConnection()} disabled={testing || saving}>{testing ? "测试中…" : "测试 AI 连接"}</button>
          <button className="primary-button" onClick={() => void save()} disabled={saving}>{saving ? "保存中…" : "保存设置"}</button>
        </div>
        <p className="key-hint"><SparkIcon /> 建议先在设置中测试连接，再回到榜单生成概览和译文。</p>
      </div>
    </div>
  );
}
