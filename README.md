# GithubTrend · GitHub 趋势速读

一个本地运行的 GitHub 热门项目发现工具。按**今天 / 本周 / 本月**查看 GitHub Trending，快速阅读项目概况，并把非中文 README 翻译成中文。

## 功能

- GitHub 官方今日、本周、本月趋势榜，展示官方周期 star 增量
- 仓库名、描述、语言搜索，以及语言筛选
- 收藏项目，收藏列表持久化
- 未配置 AI 时仍可浏览榜单与 README 原文
- 支持 OpenAI-compatible 服务和本机 Ollama
- AI 自动生成全部榜单项目的中文概览，并以每批 2 个项目并发处理
- README 原文 / 中文译文切换；翻译保留 Markdown 结构并逐段流式显示
- 榜单、README、译文、概览和图片本地缓存
- 每日 star 总数快照，为后续自有趋势统计积累数据

## 快速开始

```bash
git clone https://github.com/heixincai/GithubTrend.git
cd GithubTrend
./start.sh
```

首次启动会自动安装依赖并构建，然后打开 `http://localhost:3000`。启动脚本会同时显示手机可访问的局域网地址。

### 安卓手机使用

1. 让安卓手机和运行 GithubTrend 的电脑连接同一个 Wi-Fi。
2. 运行 `./start.sh`，在终端找到类似 `http://192.168.31.43:3000` 的“安卓手机访问”地址。
3. 在安卓 Chrome 中打开该地址。
4. 点击页面底部提示，或在 Chrome 菜单中选择“安装应用”/“添加到主屏幕”。

安装后会以全屏应用形式打开。GithubTrend 的榜单缓存、AI 请求和 SQLite 数据仍由电脑端服务处理，因此手机访问时必须保持电脑上的服务运行。

也可以手动运行：

```bash
pnpm install
pnpm dev
```

## 配置 AI

打开应用右上角「配置 AI」：

### OpenAI-compatible 服务

| 服务 | Base URL 示例 | 模型示例 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 其他兼容服务 | 服务商提供的 `/v1` 地址 | 对应模型名 |

填写 API Key 后，点击「测试 AI 连接」再保存。

如果所在网络不能直接访问目标 AI 服务，请先启动代理，再通过环境变量启动 GithubTrend：

```bash
HTTPS_PROXY=http://127.0.0.1:7890 ./start.sh
```

应用会把 `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` 传给 AI 请求。代理地址请替换成实际端口。

### Ollama

Base URL 填 `http://127.0.0.1:11434`，模型填本机已下载的模型，例如 `qwen2.5:7b`。无需 API Key。

### GitHub Token

API Key 以下拉设置中的「GitHub Token」为可选项，用于提高 GitHub API 限额。不填写也可以正常使用。

## 数据口径

周期涨星数来自 **GitHub Trending 官方页面**，不是 GithubTrend 自行统计的结果。GitHub REST API 不提供任意周期的 star 增量。

应用每天会将榜单项目的 star 总数写入 `data/githubtrend.db`，作为未来「自有趋势」能力的数据基础。

## 本地数据

所有数据默认放在 `data/`：

- `githubtrend.db`：榜单缓存、README、AI 概览、译文、收藏、设置与 star 快照
- `image-cache/`：README 图片缓存

从旧版本升级时，程序会自动继续读取已有的 `repotide.db` 或 `starscope.db`，不会清空已有收藏、设置和译文。

API 密钥保存在本机 SQLite 中。服务端 API 不会把密钥返回给浏览器。

## 开发

```bash
pnpm test        # 单元测试
pnpm exec tsc --noEmit
pnpm build
node scripts/browser-check.mjs  # 需要先启动服务
```

## 设计文档

- [术语表](./GLOSSARY.md)
- [ADR 0001：以 GitHub Trending 作为官方周期增量来源](./docs/adr/0001-official-trending-as-period-source.md)
- [ADR 0002：本地 Next.js 全栈与 SQLite](./docs/adr/0002-local-nextjs-sqlite.md)
- [ADR 0003：README 译文按 Markdown 分块并流式返回](./docs/adr/0003-stream-translated-markdown-by-chunks.md)
