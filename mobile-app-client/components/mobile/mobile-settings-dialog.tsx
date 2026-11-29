"use client";

import { useState } from "react";
import { CloseIcon, SparkIcon } from "../icons";
import { PRESETS, loadSettings, publicSettings, saveSettings } from "@/lib/mobile/settings";
import { testMobileAi } from "@/lib/mobile/ai";
import { aiEndpoint } from "@/lib/mobile/ai-response";
import type { MobileSettings } from "@/lib/mobile/types";
import type { PublicSettings } from "@/lib/types";

interface Props {
  settings: PublicSettings | null;
  onClose: () => void;
  onSaved: (settings: PublicSettings) => void;
}

export function MobileSettingsDialog({ settings, onClose, onSaved }: Props) {
  const stored = loadSettings();
  const [provider, setProvider] = useState(stored.provider);
  const [baseUrl, setBaseUrl] = useState(settings?.baseUrl || stored.baseUrl);
  const [model, setModel] = useState(settings?.model || stored.model);
  const [apiKey, setApiKey] = useState(stored.apiKey);
  const [githubToken, setGithubToken] = useState(stored.githubToken);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"info" | "success" | "error">("info");

  function changeProvider(next: "openai" | "ollama") {
    setProvider(next);
    setBaseUrl(PRESETS[next].baseUrl);
    setModel(PRESETS[next].model);
    setMessage("");
  }

  function current(): MobileSettings {
    return {
      provider, baseUrl, model, apiKey, githubToken,
      hasApiKey: Boolean(apiKey), hasGithubToken: Boolean(githubToken),
      aiConfigured: provider === "ollama" || Boolean(apiKey),
    };
  }

  function save() {
    setSaving(true);
    setMessage("");
    try {
      const next = current();
      saveSettings(next);
      onSaved(publicSettings(next));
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
      await testMobileAi(current());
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
          <div><p className="eyebrow">ANDROID SETTINGS</p><h2 id="settings-title">连接你的 AI</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="关闭"><CloseIcon /></button>
        </div>
        <p className="modal-intro">GithubTrend 独立运行在手机上。密钥只保存在应用本地，不会上传到 GithubTrend 的服务器。</p>

        <div className="provider-switch">
          <button className={provider === "openai" ? "active" : ""} onClick={() => changeProvider("openai")}>
            <strong>OpenAI-compatible</strong><small>OpenAI、DeepSeek、硅基流动等</small>
          </button>
          <button className={provider === "ollama" ? "active" : ""} onClick={() => changeProvider("ollama")}>
            <strong>Ollama</strong><small>需让手机能访问你的 Ollama 地址</small>
          </button>
        </div>

        <div className="form-grid">
          <label><span>Base URL</span><input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder={PRESETS[provider].baseUrl} autoCapitalize="none" /></label>
          <label><span>模型</span><input value={model} onChange={(event) => setModel(event.target.value)} placeholder={PRESETS[provider].model} autoCapitalize="none" /></label>
          {provider === "openai" && (
            <label className="full"><span>API Key {settings?.hasApiKey && <em>已保存</em>}</span>
              <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={settings?.hasApiKey ? "••••••••" : "sk-..."} autoComplete="off" autoCapitalize="none" />
            </label>
          )}
          <label className="full"><span>GitHub Token（可选，提高 API 限额）{settings?.hasGithubToken && <em>已保存</em>}</span>
            <input type="password" value={githubToken} onChange={(event) => setGithubToken(event.target.value)} placeholder="ghp_... 或 github_pat_..." autoComplete="off" autoCapitalize="none" />
          </label>
        </div>

        {message && <p className={`form-message ${messageKind}`}>{message}</p>}
        {provider === "openai" && baseUrl.trim() && (
          <p className="request-preview">请求地址：{aiEndpoint(baseUrl, "/chat/completions")}</p>
        )}
        <div className="modal-actions">
          <button className="quiet-button" onClick={() => void testConnection()} disabled={testing || saving}>{testing ? "测试中…" : "测试 AI 连接"}</button>
          <button className="primary-button" onClick={save} disabled={saving}>{saving ? "保存中…" : "保存设置"}</button>
        </div>
        <p className="key-hint"><SparkIcon /> Base URL 填服务根地址（如 https://api.openai.com/v1），也可以直接粘贴完整的 /chat/completions 地址。建议先测试连接。</p>
      </div>
    </div>
  );
}
