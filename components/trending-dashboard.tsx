"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookmarkIcon, ExternalIcon, FlameIcon, RefreshIcon, SearchIcon,
  SettingsIcon, SparkIcon, StarIcon,
} from "./icons";
import { formatDate, formatNumber, LanguageBadge } from "./provider-badge";
import { SettingsDialog } from "./settings-dialog";
import { ThemeSwitcher } from "./theme-switcher";
import { useTheme } from "./theme-root";
import { boardKey, describeBoardError, mergeBoard, mergeOverviewCache, requestBoard } from "@/lib/dashboard";
import type { Period, PublicSettings, TrendingItem, TrendingResponse } from "@/lib/types";

const PERIODS: Array<{ value: Period; label: string; gainLabel: string }> = [
  { value: "daily", label: "今天", gainLabel: "今日" },
  { value: "weekly", label: "本周", gainLabel: "本周" },
  { value: "monthly", label: "本月", gainLabel: "本月" },
];
const OVERVIEW_CONCURRENCY = 2;

interface FavoriteRepo extends TrendingItem {}

class NonRetryableOverviewError extends Error {}

async function loadOverview(item: TrendingItem): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch("/api/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: item.fullName, description: item.description }),
      });
      const payload = (await response.json()) as { overview?: string; error?: string };
      if (!response.ok || !payload.overview) {
        const message = payload.error || "概览生成失败";
        if (response.status !== 429 && response.status < 500) {
          throw new NonRetryableOverviewError(message);
        }
        throw new Error(message);
      }
      return payload.overview;
    } catch (cause) {
      lastError = cause;
      if (cause instanceof NonRetryableOverviewError) throw cause;
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 750 * 2 ** attempt));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("概览生成失败");
}

export function TrendingDashboard() {
  const { theme, setTheme } = useTheme();
  const [period, setPeriod] = useState<Period>("daily");
  const [boards, setBoards] = useState<Record<string, TrendingResponse>>({});
  const [boardLoading, setBoardLoading] = useState<Set<string>>(new Set());
  const [boardErrors, setBoardErrors] = useState<Record<string, string>>({});
  const [favoriteRepos, setFavoriteRepos] = useState<FavoriteRepo[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("all");
  const [boardLanguage, setBoardLanguage] = useState("all");
  const [view, setView] = useState<"trending" | "favorites">("trending");
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [overviews, setOverviews] = useState<Record<string, string>>({});
  const [overviewBusy, setOverviewBusy] = useState<Set<string>>(new Set());
  const [overviewFailed, setOverviewFailed] = useState<Set<string>>(new Set());
  const [generationEnabled, setGenerationEnabled] = useState(false);
  const inflightBoards = useRef(new Set<string>());

  const activeBoardKey = boardKey(period, boardLanguage);
  const activeBoard = boards[activeBoardKey];

  const fetchBoard = useCallback(async (
    targetPeriod: Period, targetLanguage: string, force: boolean
  ) => requestBoard(fetch, targetPeriod, targetLanguage, force), []);

  const loadTrending = useCallback(async (
    targetPeriod: Period, targetLanguage: string, force = false
  ) => {
    const key = boardKey(targetPeriod, targetLanguage);
    if (inflightBoards.current.has(key)) {
      setBoardLoading((current) => new Set(current).add(key));
      return;
    }
    inflightBoards.current.add(key);
    setBoardLoading((current) => new Set(current).add(key));
    setBoardErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    try {
      const payload = await fetchBoard(targetPeriod, targetLanguage, force);
      setBoards((current) => mergeBoard(current, key, payload));
      setOverviews((current) => mergeOverviewCache(current, payload.overviews));
      setOverviewFailed((current) => {
        const next = new Set(current);
        for (const fullName of Object.keys(payload.overviews || {})) next.delete(fullName);
        return next;
      });
    } catch (cause) {
      setBoardErrors((current) => ({
        ...current,
        [key]: describeBoardError(cause),
      }));
    } finally {
      inflightBoards.current.delete(key);
      setBoardLoading((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }, []);

  const loadFavorites = useCallback(async () => {
    const [namesResponse, reposResponse] = await Promise.all([
      fetch("/api/favorites"),
      fetch("/api/favorites?repos=1"),
    ]);
    if (namesResponse.ok) {
      const names = (await namesResponse.json()) as string[];
      setFavoriteIds(new Set(names));
    }
    if (reposResponse.ok) setFavoriteRepos((await reposResponse.json()) as FavoriteRepo[]);
  }, []);

  const loadSettings = useCallback(async () => {
    const response = await fetch("/api/settings");
    if (response.ok) setSettings((await response.json()) as PublicSettings);
  }, []);

  useEffect(() => {
    void loadTrending("daily", "all");
  }, [loadTrending]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      for (const option of PERIODS) {
        void loadTrending(option.value, "all");
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [loadTrending]);

  useEffect(() => {
    void loadFavorites();
    void loadSettings();
  }, [loadFavorites, loadSettings]);

  useEffect(() => {
    const timer = window.setTimeout(() => setGenerationEnabled(true), 800);
    return () => window.clearTimeout(timer);
  }, []);

  const loading = view === "trending" && !activeBoard && boardLoading.has(activeBoardKey);
  const error = view === "trending" ? boardErrors[activeBoardKey] || "" : "";
  const visibleItems = view === "favorites" ? favoriteRepos : activeBoard?.items || [];
  const languages = useMemo(
    () => [...new Set(visibleItems.map((item) => item.language).filter((value): value is string => Boolean(value)))].sort(),
    [visibleItems]
  );
  const filteredItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return visibleItems.filter((item) => {
      const matchesLanguage = language === "all" || item.language === language;
      const matchesQuery = !needle ||
        item.fullName.toLowerCase().includes(needle) ||
        item.description.toLowerCase().includes(needle) ||
        (item.language || "").toLowerCase().includes(needle);
      return matchesLanguage && matchesQuery;
    });
  }, [visibleItems, language, query]);

  useEffect(() => {
    if (!settings?.aiConfigured || !generationEnabled || view === "favorites" || !activeBoard) return;
    const availableSlots = Math.max(0, OVERVIEW_CONCURRENCY - overviewBusy.size);
    const candidates = filteredItems
      .filter((item) => !overviews[item.fullName] && !overviewBusy.has(item.fullName) && !overviewFailed.has(item.fullName))
      .slice(0, availableSlots);
    for (const item of candidates) {
      setOverviewBusy((current) => new Set(current).add(item.fullName));
    }
    for (const item of candidates) {
      void loadOverview(item)
        .then((overview) => {
          setOverviews((current) => ({ ...current, [item.fullName]: overview }));
        })
        .catch(() => {
          setOverviewFailed((current) => new Set(current).add(item.fullName));
        })
        .finally(() => {
          setOverviewBusy((current) => {
            const next = new Set(current);
            next.delete(item.fullName);
            return next;
          });
        });
    }
  }, [filteredItems, overviews, overviewBusy, overviewFailed, settings, generationEnabled, view, activeBoard]);

  async function toggleFavorite(item: TrendingItem) {
    const favorite = !favoriteIds.has(item.fullName);
    const next = new Set(favoriteIds);
    if (favorite) next.add(item.fullName); else next.delete(item.fullName);
    setFavoriteIds(next);
    await fetch("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: item.fullName, favorite }),
    });
    await loadFavorites();
  }

  function switchView(nextView: "trending" | "favorites") {
    setView(nextView);
    setLanguage("all");
    if (nextView === "favorites") void loadFavorites();
  }

  function chooseLanguage(nextLanguage: string) {
    setLanguage(nextLanguage);
  }

  function browseLanguageTrend() {
    if (language === "all") return;
    setBoardLanguage(language);
    setQuery("");
    void loadTrending(period, language);
  }

  function backToAllTrends() {
    setBoardLanguage("all");
    setLanguage("all");
    setQuery("");
    void loadTrending(period, "all");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <Link className="brand" href="/">
          <span className="brand-mark"><StarIcon /></span>
          <span><strong>GithubTrend</strong><small>GitHub 趋势速读</small></span>
        </Link>
        <div className="top-actions">
          <ThemeSwitcher theme={theme} onChange={setTheme} />
          <button
            className={`quiet-button ${settings?.aiConfigured ? "connected" : ""}`}
            onClick={() => setSettingsOpen(true)}
          >
            <SparkIcon />
            {settings?.aiConfigured ? `AI 已连接 · ${settings.model}` : "配置 AI"}
          </button>
          <button className="icon-button" title="设置" onClick={() => setSettingsOpen(true)}>
            <SettingsIcon />
          </button>
        </div>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow"><FlameIcon /> GITHUB TRENDING RADAR</p>
          <h1>发现正在升温的<span>开源项目</span></h1>
          <p className="hero-copy">按周期追踪热度，快速读懂项目用途，再把 README 变成你的中文阅读材料。</p>
        </div>
        <div className="hero-orb" aria-hidden="true"><StarIcon /></div>
      </section>

      <section className="control-panel">
        <div className="tabs" role="tablist" aria-label="榜单视图">
          <button className={view === "trending" ? "active" : ""} onClick={() => switchView("trending")}>趋势榜</button>
          <button className={view === "favorites" ? "active" : ""} onClick={() => switchView("favorites")}>
            我的收藏 <span>{favoriteIds.size}</span>
          </button>
        </div>
        <div className="period-tabs" role="tablist" aria-label="统计周期">
          {PERIODS.map((option) => (
            <button
              key={option.value}
              className={period === option.value && view === "trending" ? "active" : ""}
              disabled={view === "favorites"}
              onClick={() => {
                setPeriod(option.value);
                setLanguage("all");
                void loadTrending(option.value, boardLanguage);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="search-box">
          <SearchIcon />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索仓库、描述或语言" />
        </div>
        <select value={language} onChange={(event) => chooseLanguage(event.target.value)} aria-label="按语言筛选">
          <option value="all">全部语言</option>
          {languages.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        {view === "trending" && language !== "all" && (
          <button className="language-trend-button" onClick={browseLanguageTrend}>
            查看 {language} 趋势
          </button>
        )}
        {view === "trending" && boardLanguage !== "all" && (
          <button className="language-trend-button" onClick={backToAllTrends}>返回综合趋势</button>
        )}
        {view === "trending" && (
          <button
            className="refresh-button"
            onClick={() => void loadTrending(period, boardLanguage, true)}
            disabled={boardLoading.has(activeBoardKey)}
            title="刷新榜单"
          >
            <RefreshIcon className={boardLoading.has(activeBoardKey) ? "spin" : ""} /> 刷新
          </button>
        )}
      </section>

      <div className="status-line">
        <span>{view === "favorites" ? "收藏列表" : `GitHub 官方${PERIODS.find((item) => item.value === period)?.gainLabel}${boardLanguage === "all" ? "" : ` · ${boardLanguage}`}趋势`}</span>
        <span>{loading ? "正在加载榜单…" : `${filteredItems.length} 个项目`}</span>
        {!loading && boardLoading.has(activeBoardKey) && <span className="board-loading-note">正在更新榜单…</span>}
        {activeBoard?.source === "github-trending" && view === "trending" && <span className="source-note">涨星数来自 GitHub Trending</span>}
        {activeBoard?.stale && <span className="stale-warning">数据可能已过期</span>}
        {activeBoard && <span>更新于 {formatDate(activeBoard.fetchedAt)}</span>}
      </div>

      {error && <div className="notice error"><strong>榜单暂时不可用</strong><span>{error}</span><button onClick={() => void loadTrending(period, boardLanguage, true)}>重试</button></div>}
      {activeBoard?.stale && (
        <div className="notice warning">
          {activeBoard.staleFrom
            ? `GitHub 请求失败：当前展示的是「${PERIODS.find((option) => option.value === activeBoard.staleFrom)?.gainLabel ?? activeBoard.staleFrom}」榜的本地缓存。连接恢复后请刷新。`
            : "当前展示的是本地缓存。GitHub 请求失败，连接恢复后请刷新。"}
        </div>
      )}
      {!loading && !error && filteredItems.length === 0 && (
        <div className="empty-state">
          <SearchIcon />
          <h2>{view === "favorites" ? "还没有收藏项目" : "没有匹配的项目"}</h2>
          <p>{view === "favorites" ? "在榜单卡片上点击书签，项目会保存在这里。" : "试试清除搜索词或切换语言筛选。"}</p>
          {view === "trending" && language !== "all" && boardLanguage === "all" && (
            <button className="primary-button empty-action" onClick={browseLanguageTrend}>
              查看 GitHub {language} 趋势
            </button>
          )}
        </div>
      )}

      <section className={`repo-grid ${loading ? "loading" : ""}`}>
        {loading && Array.from({ length: 6 }).map((_, index) => <div className="repo-card skeleton" key={index} />)}
        {filteredItems.map((item, index) => (
          <article className="repo-card" key={item.fullName}>
            <div className="card-top">
              <span className="rank">{String(index + 1).padStart(2, "0")}</span>
              <div className="card-actions">
                <button
                  className={`bookmark ${favoriteIds.has(item.fullName) ? "active" : ""}`}
                  onClick={() => void toggleFavorite(item)}
                  title={favoriteIds.has(item.fullName) ? "取消收藏" : "收藏"}
                >
                  <BookmarkIcon filled={favoriteIds.has(item.fullName)} />
                </button>
                <a href={item.url} target="_blank" rel="noreferrer" title="在 GitHub 打开">
                  <ExternalIcon />
                </a>
              </div>
            </div>
            <Link className="repo-heading" href={`/repo/${item.fullName}`}>
              <img src={item.avatarUrl} alt="" width="40" height="40" />
              <span><strong>{item.name}</strong><small>{item.owner}</small></span>
            </Link>
            <p className="repo-description">{item.description || "这个项目还没有填写 GitHub 描述。"}</p>
            <div className="ai-overview">
              <div className="ai-label"><SparkIcon /> AI 概览</div>
              <p>{overviews[item.fullName] || (settings?.aiConfigured
                ? (overviewFailed.has(item.fullName)
                  ? "概览生成失败，进入详情页可重试"
                  : overviewBusy.has(item.fullName) ? "正在生成项目概览…" : "概览排队生成中…")
                : "配置 AI 后，这里会显示项目用途摘要。")}</p>
            </div>
            <div className="repo-meta">
              <LanguageBadge language={item.language} />
              <span><StarIcon /> {formatNumber(item.stars)}</span>
              {item.gain != null && <span className="gain"><FlameIcon /> +{formatNumber(item.gain)}</span>}
            </div>
            <Link className="read-button" href={`/repo/${item.fullName}`}>
              阅读 README <span>→</span>
            </Link>
          </article>
        ))}
      </section>

      {settingsOpen && (
        <SettingsDialog
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSaved={(next) => { setSettings(next); setSettingsOpen(false); }}
        />
      )}
      <footer><span>GithubTrend · 本地运行</span><span>数据来源 GitHub Trending · README 由 AI 翻译</span></footer>
    </main>
  );
}
