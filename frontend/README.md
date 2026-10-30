# Code Scalpel Frontend

Code Scalpel 的 Web 前端（Next.js 14 App Router，单 SPA 容纳全部模块）。整体产品说明与统一 Quickstart 见 [monorepo README](../README.md)，后端说明见 [`../backend`](../backend/README.md)。

## 快速开始

```bash
make -C .. setup       # 依赖安装到配置的 BUILD 边界
npm run dev          # http://localhost:3000，默认以同源相对路径 /api/v1 调后端
```

本地 npm scripts 会把权威源码镜像到
`${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/build/frontend-workspace/`，并把
`node_modules`、Next 输出和测试产物作为该 BUILD 工作区内的实体目录；不会在 Aranya 源码树建立兼容链接。CI 与 Docker
存在自身依赖时仍直接执行相同 npm Interface。`npm run gen:api` 是有意的源码生成入口，
会将新类型回写到 `src/lib/api-types.gen.ts`。

开发环境推荐走后端目录的同源边缘反代（Caddy `:8000` 把前端 / 后端 / 协同 WS 收敛到单一 origin，天然免 CORS，见 [`../backend/deployments/reverse-proxy/dev/Caddyfile`](../backend/deployments/reverse-proxy/dev/Caddyfile)）；跨 origin 场景用 `CS_API_URL` 运行时注入（`public/__cs-config.js` + `docker-entrypoint.sh`，不烧编译期变量）。

```bash
# Docker 部署（standalone 输出）
cp .env.example .env
../scripts/compose.sh -f docker-compose.yml up -d --build
```

## 架构速览

- **模块系统**（`src/platform/modules/` + `src/modules/`）：当前注册 codesets / doc-collections / diagram-sets / paradigms / skills / tack / tasks / market / workbench 九个 manifest；`workbench` 是指向 `/studio` 的历史模块 id。各模块声明导航、路由、扩展点与运行时资产注册，中间件按模块开关重写禁用路由。
- **API 客户端**（`src/lib/api/`）：按领域拆分方法与手写兼容类型；`openapi/openapi.yaml` 生成 `src/lib/api-types.gen.ts`，CI 以漂移门禁保持同步。
- **状态**：Zustand 管跨页与组件局部客户端状态，React Query 管服务端数据与全局会话过期处理。
- **编辑器矩阵**：CodeMirror 6（代码 / Markdown 源码与 Live）、Monaco（CSV / Skill / Draw 源码）、Plate（富文本）、Excalidraw（白板）。
- **渲染引擎**：mermaid / d2 / graphviz / plantuml / markmap / drawio / excalidraw 统一注册表（`src/components/draw/engines/`）；MapLibre（代码地图）、G6（知识图谱）、React Flow。
- **Composer**：Cody、Studio AI、Codeset Chat 等活跃聊天面共享同一输入组件，registry 驱动 `@` 引用与 `/` 命令。

## 质量门

```bash
npm run check          # lint + typecheck + vitest
npm run gate           # 推送前完整门禁：check + OpenAPI 漂移 + build + studio-ST 冒烟（条件触发）
npm run hooks:install  # 把 gate 焊进 git pre-push
```

- **studio ST 语料库**（`e2e/studio-st/`）：覆盖生成、批注修改与编辑任务等产品能力，打真实栈 + 真实 LLM，用确定性断言判产物；用例矩阵与当前数量以其 `COVERAGE.md` 为准。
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
