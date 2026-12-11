# GithubTrend · GitHub 趋势速读

一个可独立安装到 Android 手机、也支持本地网页运行的 GitHub 热门项目发现工具。按**今天 / 本周 / 本月**查看 GitHub Trending，快速阅读项目概况，并把非中文 README 翻译成中文。

## 功能

- GitHub 官方今日、本周、本月趋势榜，展示官方周期 star 增量
- 仓库名、描述、语言搜索，以及语言筛选
- 收藏项目，收藏列表持久化
- 未配置 AI 时仍可浏览榜单与 README 原文
- 支持 OpenAI-compatible 服务和 Ollama
- AI 自动生成全部榜单项目的中文概览，并以每批 2 个项目并发处理
- README 原文 / 中文译文切换；翻译保留 Markdown 结构并逐段流式显示
- 榜单、README、译文、概览和图片本地缓存
- 网页版每日 star 总数快照，为后续自有趋势统计积累数据

## Android APK（推荐）

GithubTrend 提供可直接安装的独立 Android APK。安装后由手机直接访问 GitHub 和 AI 服务，**不需要连接或运行电脑端**。

APK 下载：[`releases/GithubTrend-0.1.1-debug.apk`](./releases/GithubTrend-0.1.1-debug.apk)

1. 在 Android 手机上打开上面的 APK 下载链接。
2. 允许浏览器安装来自此来源的应用。
3. 安装后打开 GithubTrend，并按需配置 AI。

独立版的数据保存在手机应用本地：收藏、榜单缓存、README、概览与译文都不会上传到 GithubTrend 的服务器。查看趋势、README 与生成 AI 内容仍需要手机联网。

### 构建 APK

需要 Node.js 22+、JDK 21 和 Android SDK 36：

```bash
pnpm install
pnpm android:apk
```

构建产物会自动复制到 `releases/GithubTrend-0.1.1-debug.apk`。如 JDK 或 Android SDK 不在常见位置，请设置 `JAVA_HOME` / `ANDROID_HOME`。

正式发布前需要为 APK 配置自己的签名；当前 debug APK 可直接安装测试，但不应作为商店正式版本。

## 网页版

```bash
git clone https://github.com/heixincai/GithubTrend.git
cd GithubTrend
./start.sh
```

首次启动会自动安装依赖并构建，然后打开 `http://localhost:3000`。网页版仍可使用电脑端 SQLite 缓存、收藏与 AI 设置。

## 配置 AI

打开应用右上角「配置 AI」：

### OpenAI-compatible 服务

| 服务 | Base URL 示例 | 模型示例 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 其他兼容服务 | 服务商提供的 `/v1` 地址 | 对应模型名 |

填写 API Key 后，点击「测试 AI 连接」再保存。

Base URL 通常填写服务根地址（例如 `https://api.openai.com/v1`），也可以直接填写完整的 `/chat/completions` 地址。API Key 只填 Key 本身，不需要添加 `Bearer`。

如果出现 `HTTP 401`：

1. 确认 API Key 与 Base URL 属于同一家服务，没有混用不同服务商的 Key。
2. 检查 Key 是否完整、仍然有效，以及账户是否有该模型权限。
3. 确认 Base URL 没有漏掉 `/v1` 等必要路径。应用会显示服务商返回的具体报错。

网页版如果所在网络不能直接访问目标 AI 服务，请先启动代理，再通过环境变量启动 GithubTrend：

```bash
HTTPS_PROXY=http://127.0.0.1:7890 ./start.sh
```

网页版会把 `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` 传给 AI 请求。代理地址请替换成实际端口。Android 独立版直接使用手机当前网络。

### Ollama

网页版可将 Base URL 填为 `http://127.0.0.1:11434`。Android 独立版需填写手机能够访问的 Ollama 地址；`127.0.0.1` 在手机上指向手机自身，不是电脑。模型示例为 `qwen2.5:7b`，无需 API Key。

### GitHub Token

API Key 以下拉设置中的「GitHub Token」为可选项，用于提高 GitHub API 限额。不填写也可以正常使用。

### 榜单打不开（GitHub 直连超时或被重置）

网页版的榜单、README 与图片请求按以下顺序出网：设置中填写的「GitHub 代理地址」 → `HTTP_PROXY` / `HTTPS_PROXY` 环境变量 → 直连。
直连失败（超时、连接被重置或拒绝）时，程序会自动探测本机常见代理端口（7890、7897、7891、1080、10808、10809、8118），
找到能访问 GitHub 的端口后记住它并重试；之后该代理关闭时会自动恢复直连。不想自动探测时，在设置中明确填写代理地址即可。
Android 独立版由手机直接访问 GitHub，需要手机网络本身可以访问 GitHub。
## 数据口径

周期涨星数来自 **GitHub Trending 官方页面**，不是 GithubTrend 自行统计的结果。GitHub REST API 不提供任意周期的 star 增量。

网页版每天会将榜单项目的 star 总数写入 `data/githubtrend.db`，作为未来「自有趋势」能力的数据基础。

## 本地数据

网页版数据默认放在 `data/`：

- `githubtrend.db`：榜单缓存、README、AI 概览、译文、收藏、设置与 star 快照
- `image-cache/`：README 图片缓存

Android 独立版使用应用私有存储保存收藏、榜单缓存、README、AI 概览与译文。

从旧版本升级时，程序会自动继续读取已有的 `repotide.db` 或 `starscope.db`，不会清空已有收藏、设置和译文。

网页版的 API 密钥保存在本机 SQLite 中，服务端 API 不会把密钥返回给浏览器；Android 独立版的密钥只保存在手机应用本地。

## 开发

```bash
pnpm test                                # 单元测试
pnpm exec tsc --noEmit                   # 网页端类型检查
pnpm build                               # 网页端生产构建
pnpm --dir mobile-app-client exec tsc --noEmit
pnpm --dir mobile-app-client build       # 静态手机客户端
node scripts/browser-check.mjs           # 需要先启动网页版
```

## 设计文档

- [术语表](./GLOSSARY.md)
- [ADR 0001：以 GitHub Trending 作为官方周期增量来源](./docs/adr/0001-official-trending-as-period-source.md)
- [ADR 0002：本地 Next.js 全栈与 SQLite](./docs/adr/0002-local-nextjs-sqlite.md)
- [ADR 0003：README 译文按 Markdown 分块并流式返回](./docs/adr/0003-stream-translated-markdown-by-chunks.md)
