"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeftIcon, BookmarkIcon, ExternalIcon, FlameIcon, RefreshIcon, SparkIcon, StarIcon } from "../icons";
import { formatDate, formatNumber, LanguageBadge } from "../provider-badge";
import { ThemeSwitcher } from "../theme-switcher";
import { useTheme } from "../theme-root";
import { MobileSettingsDialog } from "./mobile-settings-dialog";
import { getCachedRepo, loadReadme, loadRepo, publicSettingsFromStorage, rememberRepoFromUrl } from "@/lib/mobile/client";
import { generateMobileOverview, translateMobileReadme } from "@/lib/mobile/ai";
import { readFavoriteIds, readOverview, saveFavoriteIds } from "@/lib/mobile/cache";
import { resolvedReadmeLink } from "@/lib/image-url";
import type { PublicSettings, ReadmeResult, RepoDetail } from "@/lib/types";

interface Props { fullName: string }

function mobileImageUrl(src: string | undefined, fullName: string): string | undefined {
  if (!src || src.startsWith("data:") || src.startsWith("#")) return src;
  try {
    const resolved = src.startsWith("//") ? new URL(`https:${src}`) : new URL(src);
    return ["http:", "https:"].includes(resolved.protocol) ? resolved.toString() : undefined;
  } catch {
    const clean = src.replace(/^\.\//, "").replace(/\/+/, "");
    return `https://raw.githubusercontent.com/${fullName}/HEAD/${clean}`;
  }
}

export function MobileRepoReader({ fullName }: Props) {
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
    const currentSettings = publicSettingsFromStorage();
    setSettings(currentSettings);
    setFavorite(readFavoriteIds().some((name) => name.toLowerCase() === fullName.toLowerCase()));
    if (!getCachedRepo(fullName)) rememberRepoFromUrl(fullName);
    if (!getCachedRepo(fullName)) {
      setError("仓库地址无效，请返回趋势榜后重新进入。");
      setLoading(false);
      return;
    }
    const [repoResult, readmeResult] = await Promise.allSettled([
      loadRepo(fullName),
      loadReadme(fullName),
    ]);
    if (repoResult.status === "fulfilled") setRepo(repoResult.value);
    if (readmeResult.status === "fulfilled") {
      setReadme(readmeResult.value);
    } else {
      setError(readmeResult.reason instanceof Error ? readmeResult.reason.message : "README 加载失败");
    }
    setLoading(false);
  }, [fullName]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!settings?.aiConfigured || !repo || overviewLoaded) return;
    setOverviewLoaded(true);
    const cached = readOverview(fullName);
    if (cached) setOverview(cached);
    else void generateOverview();
    // Generate once after repository metadata is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.aiConfigured, repo, overviewLoaded]);

  async function generateOverview(force = false) {
    setOverviewBusy(true);
    setOverviewError("");
    try {
      const result = await generateMobileOverview(fullName, repo?.description || "", force);
      if (result.code === "AI_NOT_CONFIGURED") {
        setOverviewError("尚未配置 AI。先连接 OpenAI-compatible 服务或 Ollama。");
        return;
      }
      if (!result.overview) throw new Error(result.error || "概览生成失败");
      setOverview(result.overview);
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
      for await (const chunk of translateMobileReadme(fullName, readme?.content || "", readmeSha, controller.signal)) {
        setTranslation((current) => current + (current ? "\n\n" : "") + chunk);
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        setTranslationError("翻译已停止。");
        return;
      }
      setTranslationError(cause instanceof Error ? cause.message : "翻译失败");
    } finally {
      setTranslating(false);
      translationAbort.current = null;
    }
  }

  function stopTranslation() {
    translationAbort.current?.abort();
  }

  function toggleFavorite() {
    const saved = readFavoriteIds();
    const exists = saved.some((name) => name.toLowerCase() === fullName.toLowerCase());
    const next = exists
      ? saved.filter((name) => name.toLowerCase() !== fullName.toLowerCase())
      : [fullName, ...saved];
    saveFavoriteIds(next);
    setFavorite(!exists);
  }

  if (loading) return <main className="reader-shell"><div className="reader-loading">正在读取项目…</div></main>;

  return (
    <main className="reader-shell">
      <header className="reader-topbar">
        <a href="/" className="back-link"><ArrowLeftIcon /> 返回榜单</a>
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
              <p>{repo.description || "这个项目还没有填写 GitHub 描述。"}</p>
              <div className="repo-meta">
                <LanguageBadge language={repo.language} />
                <span><StarIcon /> {formatNumber(repo.stars)}</span>
                <span><StarIcon /> {formatNumber(repo.forks)} forks</span>
                {repo.officialGain != null && <span className="gain"><FlameIcon /> 官方 +{formatNumber(repo.officialGain)}</span>}
              </div>
            </div>
          </div>
          <div className="repo-header-actions">
            <button className={`bookmark-label ${favorite ? "active" : ""}`} onClick={toggleFavorite}>
              <BookmarkIcon filled={favorite} /> {favorite ? "已收藏" : "收藏"}
            </button>
            <a className="primary-button" href={repo.url} target="_blank" rel="noreferrer">在 GitHub 查看 <ExternalIcon /></a>
          </div>
        </section>
      )}

      <section className="overview-panel">
        <div className="overview-heading">
          <div className="ai-label"><SparkIcon /> AI 项目概览</div>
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
                  <p>{settings?.aiConfigured ? "保留标题、代码块和链接结构，逐段翻译并缓存结果。" : "在设置中连接 OpenAI-compatible 服务。"}</p>
                  {!settings?.aiConfigured && <button className="primary-button" onClick={() => setSettingsOpen(true)}>配置 AI</button>}
                </div>
              )}
              {settings?.aiConfigured && (
                <div className="translate-actions">
                  <button className="quiet-button" onClick={() => void translate(readme?.sha)} disabled={translating || !readme}>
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

      <footer><span>GithubTrend · Android 独立版</span><span>译文由 AI 生成，请以原文为准</span></footer>
      {settingsOpen && (
        <MobileSettingsDialog
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSaved={(next) => { setSettings(next); setSettingsOpen(false); }}
        />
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
          img: ({ src, alt }) => <img src={typeof src === "string" ? mobileImageUrl(src, fullName) : undefined} alt={alt || ""} loading="lazy" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
