# GithubTrend

GithubTrend（中文名：GitHub 趋势速读）是一个本地运行的 GitHub 热门项目发现与阅读工具。它关注的是“最近正在获得关注”的仓库，而不是全站 star 总数排行榜。

## Language

**榜单项目（Trending Entry）**：
在选定周期和语言范围内，由 GitHub Trending 页面列出的一个代码仓库。
_Avoid_: 热门仓库、趋势仓库

**官方周期增量（Official Period Gain）**：
GitHub Trending 页面在今日、本周或本月口径下展示的 star 增长数。
_Avoid_: 涨星数、star 增量（单独使用时口径不清）

**自有快照（Star Snapshot）**：
GithubTrend 在某个自然日记录的仓库 star 总数，用于未来计算不依赖 GitHub Trending 的增长趋势。
_Avoid_: 历史数据、趋势缓存

**AI 概览（AI Overview）**：
基于仓库元数据和 README 片段生成的中文短摘要，用于帮助用户快速判断项目用途。
_Avoid_: 项目简介、AI 描述

**AI 译文（AI Translation）**：
由语言模型生成并保留 Markdown 结构的 README 中文版本。
_Avoid_: 中文 README、翻译缓存

**提供方配置（Provider Configuration）**：
用于访问 OpenAI-compatible 服务或本机 Ollama 的地址、模型与凭据集合。
_Avoid_: API 设置、模型配置

**过期数据（Stale Data）**：
外部服务不可用时，从本地缓存返回且超过正常刷新周期的数据。
_Avoid_: 旧数据、离线数据
