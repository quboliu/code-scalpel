# Code Scalpel Frontend

Code Scalpel 的 Web 前端（Next.js 14 App Router，单 SPA 容纳全部模块）。整体产品说明与统一 Quickstart 见 [monorepo README](../README.md)，后端说明见 [`../backend`](../backend/README.md)。

## 快速开始

```bash
npm ci
npm run dev          # http://localhost:3000，默认以同源相对路径 /api/v1 调后端
```

开发环境推荐走后端目录的同源边缘反代（Caddy `:8000` 把前端 / 后端 / 协同 WS 收敛到单一 origin，天然免 CORS，见 [`../backend/deployments/reverse-proxy/dev/Caddyfile`](../backend/deployments/reverse-proxy/dev/Caddyfile)）；跨 origin 场景用 `CS_API_URL` 运行时注入（`public/__cs-config.js` + `docker-entrypoint.sh`，不烧编译期变量）。

```bash
# Docker 部署（standalone 输出）
cp .env.example .env
docker compose up -d --build
```

## 架构速览

- **模块系统**（`src/platform/modules/` + `src/modules/`）：8 个业务模块（codesets / doc-collections / diagram-sets / skills / tack / tasks / market / workbench）各自声明 `manifest.ts`（导航、路由、扩展点）与 `runtime.ts`（资产类型注册）；中间件按模块开关重写禁用路由。
- **API 客户端**（`src/lib/api/`）：25 个领域模块 + 254 个共享类型；OpenAPI 契约（`openapi/openapi.yaml`，236 路径）代码生成类型，CI 有漂移门禁。
- **状态**：Zustand（6 store）+ React Query（全局 401 会话过期处理）。
- **编辑器矩阵**：CodeMirror 6（代码 / Markdown 源码与 Live）、Monaco（CSV / Skill / Draw 源码）、Plate（富文本）、Excalidraw（白板）。
- **渲染引擎**：mermaid / d2 / graphviz / plantuml / markmap / drawio / excalidraw 统一注册表（`src/components/draw/engines/`）；MapLibre（代码地图）、G6（知识图谱）、React Flow。
- **Composer**：五个聊天面（Cody / Studio AI / Codeset Chat / Doc AI / AIChat）共享同一输入组件，registry 驱动 `@` 引用与 `/` 命令。

## 质量门

```bash
npm run check          # lint + typecheck + vitest（≈600 单测）
npm run gate           # 推送前完整门禁：check + OpenAPI 漂移 + build + studio-ST 冒烟（条件触发）
npm run hooks:install  # 把 gate 焊进 git pre-push
```

- **studio ST 语料库**（`e2e/studio-st/`）：40+ 条产品能力级系统测试（生成 / 批注修改 / 编辑任务全类型），打真实栈 + 真实 LLM，用确定性断言判产物；矩阵见其 `COVERAGE.md`。
- **e2e 回归钉子**：`golden-path`（新账号注册 → 建 codeset → 上传 ZIP → 分析完成）、`nav-alignment`（三视口 × 全路由导航对齐矩阵）、`commercial-smoke`、`smoke`。

## 目录导航

| 目录 | 内容 |
| --- | --- |
| `src/app/(dashboard)/` | 各模块页面（App Router） |
| `src/components/` | 共享组件（studio / draw / composer / cody / hf 设计系统等） |
| `src/lib/` | API 客户端、i18n、领域逻辑 |
| `src/platform/modules/` | 模块系统基座 |
| `e2e/` | Playwright 用例（含 studio-st 语料库） |
| `messages/` | 六语言 i18n 目录 |

工程纪律与更细的架构说明见 [CLAUDE.md](CLAUDE.md)。
