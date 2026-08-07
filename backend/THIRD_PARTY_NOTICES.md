# Third Party Notices

本文件列出 `code-scalpel` 仓库（含 `frontend/` Next.js 前端、`backend/internal/` 与 `backend/pkg/` Go 后端、`backend/deployments/` 部署脚本）所使用的核心三方依赖、视觉模仿来源与其许可证。

本文件维护原则：
- 仅列**核心、用户可感知、或视觉/架构上有借鉴**的三方组件
- 完整依赖列表见 `frontend/package.json`、`backend/go.mod`、`backend/deployments/`
- 视觉模仿来源单独列出（非源码引入，但需透明声明）

最近更新：2026-05-18（Draw V3 任务 U3 落地）。

---

## 1. 视觉模仿来源（非源码引入）

### 1.1 ai-draw-nexus

- 站点：`https://ai-draw-nexus.aizhi.site/`
- 作者：刘俊涛（liujuntao123，微信 `liujuntaoljt`）
- 状态：部署后 Vite SPA + minified bundle，**无公开源码**（旧版 `liujuntao123/smart-excalidraw-next` 在 GitHub 留有但已弃用；新版 `liujuntao123/ai-draw-nexus` GitHub 404）
- 引用方式：本仓库 `frontend/src/app/(dashboard)/draw/` 模块视觉对齐其 UI（两栏布局 + Source 浮窗 + 引擎 chip + 圆形 send button + 模板库 modal 等）
- 合规路径：仅通过公开 HTML / CSS bundle 与浏览器截图提取 design tokens（色板、字号、间距、圆角、阴影），用我方自有 React + Tailwind 代码重写；**不反编译 minified JS、不复制对方图片资产、不抄袭品牌资料**
- 授权：repo owner 已通过作者微信取得授权
- 视觉调研留档：`docs/change/202605180029-draw-ui-port-from-smart-excalidraw-next/ref-shots/`

### 1.2 smart-excalidraw-next（已弃用）

- 仓库：`https://github.com/liujuntao123/smart-excalidraw-next`
- 许可证：README 写 MIT 但仓库无 LICENSE 文件
- 引用方式：同 §1.1，仅作视觉参考

---

## 2. 前端核心依赖（`frontend/package.json`）

### 2.1 绘图引擎（Draw 模块直接依赖）

| 组件 | 版本 | License | 用途 |
|---|---|---|---|
| `@excalidraw/excalidraw` | ^0.18.0 | MIT | Excalidraw 引擎，画布 + 工具栏 |
| `@excalidraw/mermaid-to-excalidraw` | ^2.2.2 | MIT | Mermaid → Excalidraw 转换 |
| `mermaid` | ^11.13.0 | MIT | Mermaid 引擎，client-side SVG 渲染 |
| `@hpcc-js/wasm-graphviz` | ^1.21.5 | Apache-2.0 | Graphviz WASM 客户端渲染 |
| `@viz-js/viz` | ^3.25.0 | MIT | Graphviz 备用渲染 |
| `@terrastruct/d2` | ^0.1.33 | MPL-2.0 | D2 引擎客户端 |

### 2.2 框架与 UI 组件

| 组件 | 版本 | License | 用途 |
|---|---|---|---|
| `next` | ^14.2.21 | MIT | Next.js 框架 |
| `react` / `react-dom` | ^18.3.1 | MIT | React 核心 |
| `@radix-ui/*` | various | MIT | shadcn/ui 底层无样式组件 |
| `tailwindcss-animate` / `tailwind-merge` / `clsx` / `class-variance-authority` | various | MIT | Tailwind 工具链 |
| `lucide-react` | ^0.469.0 | ISC | 图标库 |
| `@monaco-editor/react` | ^4.7.0 | MIT | Monaco 编辑器（FloatingSourcePanel 内） |
| `react-resizable-panels` | ^4.11.1 | MIT | ResizableShell 两栏壳 |
| `react-virtuoso` | ^4.18.4 | MIT | AIChat 消息列虚拟滚动 |
| `react-markdown` / `remark-gfm` | various | MIT | Markdown 渲染 |
| `sonner` | ^2.0.7 | MIT | Toast |

### 2.3 数据与状态

| 组件 | 版本 | License | 用途 |
|---|---|---|---|
| `@tanstack/react-query` | ^5.62.11 | MIT | 数据查询缓存 |
| `zustand` | ^5.0.3 | MIT | 状态管理 |
| `ai` | ^6.0.146 | Apache-2.0 | Vercel AI SDK（LLM 流式接入） |
| `@ai-sdk/openai` | ^3.0.50 | Apache-2.0 | OpenAI / 兼容协议 provider |
| `zod` | ^3.24.1 | MIT | Schema 校验 |
| `idb` | ^8.0.3 | ISC | IndexedDB 持久化 |

### 2.4 图与可视化（非 Draw 模块）

| 组件 | 版本 | License | 用途 |
|---|---|---|---|
| `@antv/g6` | ^5.0.25 | MIT | Graph 模块渲染引擎 |
| `@xyflow/react` | ^12.10.2 | MIT | Graph V2 React Flow |
| `graphology` 等 | various | MIT | 图算法（社区发现等） |
| `elkjs` | ^0.9.3 | EPL-2.0 | 自动布局算法 |

### 2.5 富文本编辑（非 Draw 模块）

| 组件 | 版本 | License | 用途 |
|---|---|---|---|
| `@udecode/plate*` | ^48.x | MIT | Plate 富文本框架 |
| `slate` / `slate-react` / `slate-history` | various | MIT | Slate 富文本底层 |

### 2.6 导出

| 组件 | 版本 | License | 用途 |
|---|---|---|---|
| `jspdf` | ^4.2.1 | MIT | PDF 导出 |

---

## 3. 后端依赖（`go.mod` 核心）

详细列表见 `go.mod`，核心列：

| 模块 | License | 用途 |
|---|---|---|
| `github.com/gin-gonic/gin` v1.11.0 | MIT | HTTP framework |
| `github.com/jackc/pgx/v5` v5.7.2 | MIT | PostgreSQL 驱动 |
| `gorm.io/gorm` v1.31.1 + `gorm.io/driver/postgres` v1.6.0 | MIT | ORM |
| `github.com/pgvector/pgvector-go` v0.3.0 | MIT | pgvector 客户端（diagram_embeddings 向量检索） |
| `github.com/golang-jwt/jwt/v5` v5.3.0 | MIT | JWT 鉴权 |
| `github.com/caarlos0/env/v10` v10.0.0 | MIT | 环境变量解析 |
| `github.com/minio/minio-go/v7` v7.0.98 | Apache-2.0 | 对象存储客户端 |
| `github.com/modelcontextprotocol/go-sdk` v1.4.1 | MIT | MCP 协议 SDK |
| `github.com/neo4j/neo4j-go-driver/v5` v5.28.4 | Apache-2.0 | Neo4j 客户端（Graph 模块） |
| `github.com/prometheus/client_golang` v1.23.2 | Apache-2.0 | 指标暴露 |
| `github.com/tree-sitter/*` various | MIT | 多语言 tree-sitter 解析（C/CPP/Go/Java/Python/Rust） |
| `golang.org/x/tools` v0.41.0 | BSD-3-Clause | 代码分析工具 |
| `google.golang.org/protobuf` v1.36.11 | BSD-3-Clause | Protobuf |
| `gopkg.in/yaml.v3` v3.0.1 | Apache-2.0 / MIT | 配置解析 |

LLM 接入：前端通过 Vercel AI SDK（§2.3）直连 OpenAI / SiliconFlow 兼容协议 endpoint，后端不直接持有 LLM client。

---

## 4. 部署 / 服务镜像（`deployments/`）

| 镜像 | License | 说明 |
|---|---|---|
| `postgres:16` + `pgvector/pgvector:pg16` | PostgreSQL License + MIT | 数据库 |
| `plantuml/plantuml-server:tomcat` | GPL-3.0 | PlantUML server-side SVG 渲染（drawv3-smoke 内网，仅作为外部服务调用，不引入到本仓库源码） |

**PlantUML GPL 说明**：仅以「独立服务 + HTTP 调用」方式集成，本仓库不引入 PlantUML 源码或链接其 Java 库，因此不构成 GPL 传染。

---

## 5. Draw.io（iframe 集成）

- 站点：`https://app.diagrams.net/`（默认）或本地自部署 `https://embed.diagrams.net`
- 仓库：`https://github.com/jgraph/drawio`
- License：Apache-2.0
- 引用方式：`DrawIoCanvas.tsx` 通过 iframe 嵌入第三方实例，使用 postMessage 协议双向通信。**本仓库不打包 drawio 源码或资产**。

---

## 6. 设计 token 灵感

`frontend/tailwind.config.ts` 中的 `brand-soft / brand-hover / brand-active`、`surface-{lowest,low,high}`、`shadow-soft / shadow-strong / shadow-float` 等 token 提取自 §1.1 ai-draw-nexus 公开 CSS bundle，用于视觉对齐。提取的是数值（色值、阴影偏移），不构成源码引用。

shadcn/ui 主题（`--primary`、`--background`、`--radius` 等）保留默认值，license 跟随 shadcn/ui（MIT）。

---

## 7. 字体

| 字体 | License | 用途 |
|---|---|---|
| `@fontsource/maple-mono` ^5.2.6 | OFL-1.1 | 等宽字体（编辑器 / 代码） |

---

## 8. 投诉 / 修正

若发现本文件 attribution 遗漏或错误，请在 `github.com/quboliu/code-scalpel` 提交 issue。
