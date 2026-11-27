"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeftIcon, BookmarkIcon, ExternalIcon, FlameIcon, RefreshIcon, SparkIcon, StarIcon } from "./icons";
import { formatDate, formatNumber, LanguageBadge } from "./provider-badge";
import { proxiedImageUrl, resolvedReadmeLink } from "@/lib/image-url";
import { SettingsDialog } from "./settings-dialog";
import { ThemeSwitcher } from "./theme-switcher";
import { useTheme } from "./theme-root";
import type { PublicSettings, ReadmeResult, RepoDetail } from "@/lib/types";

interface Props { fullName: string }

export function RepoReader({ fullName }: Props) {
  const { theme, setTheme } = useTheme();
  const [repo, setRepo] = useState<RepoDetail | null>(null);
  const [readme, setReadme] = useState<ReadmeResult | null>(null);
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [favorite, setFavorite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState("");
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [overviewBusy, setOverviewBusy] = useState(false);
  const [overviewError, setOverviewError] = useState("");
  const [mode, setMode] = useState<"original" | "translated">("original");
  const [translation, setTranslation] = useState("");
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState("");
  const translationAbort = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [repoResponse, readmeResponse, settingsResponse, favoriteResponse] = await Promise.all([
        fetch(`/api/repo?repo=${encodeURIComponent(fullName)}`),
        fetch(`/api/readme?repo=${encodeURIComponent(fullName)}`),
        fetch("/api/settings"),
        fetch("/api/favorites"),
      ]);
      const repoPayload = (await repoResponse.json()) as RepoDetail & { error?: string };
      if (!repoResponse.ok) throw new Error(repoPayload.error || "项目加载失败");
      setRepo(repoPayload);
      if (readmeResponse.ok) setReadme((await readmeResponse.json()) as ReadmeResult);
      else setError(((await readmeResponse.json()) as { error?: string }).error || "README 加载失败");
      if (settingsResponse.ok) setSettings((await settingsResponse.json()) as PublicSettings);
      if (favoriteResponse.ok) setFavorite(((await favoriteResponse.json()) as string[]).includes(fullName));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "项目加载失败");
    } finally {
      setLoading(false);
    }
  }, [fullName]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!settings?.aiConfigured || !repo || overviewLoaded) return;
    setOverviewLoaded(true);
    void generateOverview();
    // generateOverview reads the latest repo state once settings are available.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.aiConfigured, repo, overviewLoaded]);

  async function generateOverview(force = false) {
    setOverviewBusy(true);
    setOverviewError("");
    try {
      const response = await fetch("/api/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, description: repo?.description, forceRefresh: force }),
      });
      const payload = (await response.json()) as { overview?: string; error?: string; code?: string };
      if (payload.code === "AI_NOT_CONFIGURED") {
        setOverviewError("尚未配置 AI。先连接 OpenAI-compatible 服务或 Ollama。");
        return;
      }
      if (!response.ok || !payload.overview) throw new Error(payload.error || "概览生成失败");
      setOverview(payload.overview);
    } catch (cause) {
      setOverviewError(cause instanceof Error ? cause.message : "概览生成失败");
    } finally {
      setOverviewBusy(false);
    }
  }

  async function translate(readmeSha?: string) {
    if (!readmeSha) return;
    translationAbort.current?.abort();
    const controller = new AbortController();
    translationAbort.current = controller;
    setTranslating(true);
    setTranslationError("");
    setTranslation("");
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const payload = (await response.json()) as { error?: string; code?: string };
        setTranslationError(payload.code === "AI_NOT_CONFIGURED" ? "请先配置 AI，再生成中文译文。" : payload.error || "翻译失败");
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as { type: string; content?: string; error?: string };
          if (event.type === "chunk" && event.content) {
            setTranslation((current) => current + (current ? "\n\n" : "") + event.content);
          }
          if (event.type === "error") throw new Error(event.error || "翻译失败");
        }
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") { setTranslationError("翻译已停止。"); return; }
      setTranslationError(cause instanceof Error ? cause.message : "翻译失败");
    } finally {
      setTranslating(false);
      translationAbort.current = null;
    }
  }

  function stopTranslation() {
    translationAbort.current?.abort();
  }

  async function toggleFavorite() {
    const next = !favorite;
    setFavorite(next);
    await fetch("/api/favorites", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, favorite: next }),
    });
  }

  if (loading) return <main className="reader-shell"><div className="reader-loading">正在读取项目…</div></main>;

  return (
    <main className="reader-shell">
      <header className="reader-topbar">
        <Link href="/" className="back-link"><ArrowLeftIcon /> 返回榜单</Link>
        <div className="top-actions">
          <ThemeSwitcher theme={theme} onChange={setTheme} />
          <button className={`quiet-button ${settings?.aiConfigured ? "connected" : ""}`} onClick={() => setSettingsOpen(true)}>
            <SparkIcon /> {settings?.aiConfigured ? "AI 已连接" : "配置 AI"}
          </button>
          <button className="icon-button" onClick={() => setSettingsOpen(true)} aria-label="设置">⚙</button>
        </div>
      </header>

      {error && <div className="notice error"><strong>README 暂时不可用</strong><span>{error}</span><button onClick={() => void load()}>重试</button></div>}

      {repo && (
        <section className="repo-header">
          <div className="repo-title">
            <img src={repo.avatarUrl} alt="" width="64" height="64" />
            <div>
              <p className="repo-owner">{repo.owner} /</p>
              <h1>{repo.name}</h1>
              <p>{repo.description || "这个项目还没有填写描述。"}</p>
              <div className="repo-meta large">
                <LanguageBadge language={repo.language} />
                <span><StarIcon /> {formatNumber(repo.stars)} stars</span>
                <span><StarIcon /> {formatNumber(repo.forks)} forks</span>
                {repo.officialGain != null && <span className="gain"><FlameIcon /> 官方{repo.officialPeriod === "daily" ? "今日" : repo.officialPeriod === "weekly" ? "本周" : "本月"} +{formatNumber(repo.officialGain)}</span>}
              </div>
            </div>
          </div>
          <div className="repo-header-actions">
            <button className={`bookmark-label ${favorite ? "active" : ""}`} onClick={() => void toggleFavorite()}>
              <BookmarkIcon filled={favorite} /> {favorite ? "已收藏" : "收藏"}
            </button>
            <a className="primary-button" href={repo.url} target="_blank" rel="noreferrer">在 GitHub 查看 <ExternalIcon /></a>
          </div>
        </section>
      )}

      <section className="overview-panel">
        <div className="overview-heading"><div className="ai-label"><SparkIcon /> AI 项目概览</div>
          {overview && <button className="text-button" onClick={() => void generateOverview(true)} disabled={overviewBusy}>重新生成</button>}
        </div>
        {overview ? <p>{overview}</p> : (
          <div className="overview-empty">
            <p>{settings?.aiConfigured ? "用两三句话了解这个项目做什么、适合谁。" : "连接 AI 后生成一段中文项目概览。"}</p>
            <button className="quiet-button" onClick={() => settings?.aiConfigured ? void generateOverview() : setSettingsOpen(true)} disabled={overviewBusy}>
              <SparkIcon /> {overviewBusy ? "生成中…" : settings?.aiConfigured ? "生成概览" : "去配置 AI"}
            </button>
          </div>
        )}
        {overviewError && <p className="inline-error">{overviewError}</p>}
      </section>

      <section className="readme-section">
        <div className="readme-toolbar">
          <div className="readme-tabs">
            <button className={mode === "original" ? "active" : ""} onClick={() => setMode("original")}>README 原文</button>
            <button className={mode === "translated" ? "active" : ""} onClick={() => setMode("translated")}>中文译文</button>
          </div>
          <span className="readme-meta">{readme ? `缓存于 ${formatDate(readme.fetchedAt)}` : ""}</span>
        </div>

        <div className="readme-frame">
          {mode === "original" ? (
            readme ? <MarkdownView content={readme.content} fullName={fullName} /> : <div className="empty-readme">暂未获取到 README。</div>
          ) : (
            <div>
              {translation ? <MarkdownView content={translation} fullName={fullName} /> : (
                <div className="translate-empty">
                  <SparkIcon />
                  <h2>{settings?.aiConfigured ? "把 README 翻译成中文" : "先连接 AI 服务"}</h2>
                  <p>{settings?.aiConfigured ? "保留标题、代码块和链接结构，逐段翻译并缓存结果。" : "在设置中连接 OpenAI-compatible 服务或本机 Ollama。"}</p>
                  {!settings?.aiConfigured && <button className="primary-button" onClick={() => setSettingsOpen(true)}>配置 AI</button>}
                </div>
              )}
              {settings?.aiConfigured && (
                <div className="translate-actions">
                  <button className="quiet-button" onClick={() => void translate(readme?.sha)} disabled={translating}>
                    <RefreshIcon className={translating ? "spin" : ""} /> {translating ? "翻译中…" : translation ? "重新翻译" : "生成中文译文"}
                  </button>
                  {translating && <button className="text-button" onClick={stopTranslation}>停止</button>}
                </div>
              )}
              {translating && !translation && <div className="streaming-placeholder">正在分段调用 AI，首段译文生成后会自动显示…</div>}
              {translationError && <p className="inline-error">{translationError}</p>}
            </div>
          )}
        </div>
      </section>

      <footer><span>GithubTrend · README 原文与译文均保留 Markdown 结构</span><span>译文由 AI 生成，请以原文为准</span></footer>
      {settingsOpen && (
        <SettingsDialog settings={settings} onClose={() => setSettingsOpen(false)} onSaved={(next) => { setSettings(next); setSettingsOpen(false); }} />
      )}
    </main>
  );
}

function MarkdownView({ content, fullName }: { content: string; fullName: string }) {
  return (
    <article className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => <a href={resolvedReadmeLink(href, fullName)} target="_blank" rel="noreferrer">{children}</a>,
          img: ({ src, alt }) => <img src={typeof src === "string" ? proxiedImageUrl(src, fullName) : undefined} alt={alt || ""} loading="lazy" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
