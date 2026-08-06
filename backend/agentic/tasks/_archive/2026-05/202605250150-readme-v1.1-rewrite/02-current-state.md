# 现状分析

## 任务信息

- Task ID: 202605250150-readme-v1.1-rewrite
- 日期: 2026-05-25

## 1. README.md 主要过时点（代码侧证据）

### 1.1 整体定位（README:1-5）

README 写："语义代码知识图谱"、"上传项目源码 (ZIP)，在后台生成语义图谱"、
"当前版本已支持：Go + Java + Rust"。

实际：通过 `web/app/src/app/(dashboard)/page.tsx` 首页和 SideNav 看到，主导航
已是 Code / Diagrams / Skills / Tack / Tasks / Workbench。ZIP 分析只是 Code
模块下众多功能之一。

### 1.2 前端路径（README:114-130）

| README 列出 | 实际状态 |
| --- | --- |
| `/projects` | 不存在；实际是 `/codesets` |
| `/projects/new` | 不存在；实际是 `/codesets/new` |
| `/observability` | **已删除**，无对应 page.tsx |
| `/projects/:id` | 不存在；实际是 `/codesets/[id]` |
| `/projects/:id/upload` | 不存在；`/codesets/[id]/upload` **永久 redirect** 到 `/codesets/[id]`（task 202605201047） |
| `/projects/:id/graph` | 不存在；实际是 `/codesets/[id]/graph` |
| `/projects/:id/files` | 不存在；实际是 `/codesets/[id]/files` |

README **完全没提**的实际路由（56 个 page.tsx，节选关键）：

- Codeset 内：`/codesets/[id]/space`、`/qa`、`/agent`、`/agent/decks`、
  `/agent/run/[slug]`、`/profile`、`/artifacts/[artifactId]`、`/catalog`、
  `/explorer`、`/insights`、`/query`、`/analysis`、`/runs/[runId]`、
  `/graph/catalog`
- 顶层模块：`/diagram-sets`、`/diagram-sets/[id]`、`/doc-collections`、
  `/doc-collections/[documentId]`、`/skills`、`/assistant`、
  `/analysis-templates`、`/graph-templates`、`/graph-templates/[templateId]`、
  `/graph-db`、`/graph-db/[codesetId]`（+ 5 个子路由）
- Tack：`/tack`、`/tack/llm`、`/tack/memory`、`/tack/skills`、`/tack/tools`、
  `/tack/workflows`
- Tasks：`/tasks`、`/tasks/active`、`/tasks/agent`、`/tasks/generation`、
  `/tasks/jobs`、`/tasks/profile-cards`、`/tasks/services`
- Workbench：`/workbench`、`/workbench/code`、`/workbench/doc`、
  `/workbench/draw`（Draw V3 入口）

完整列表：`find web/app/src/app -name 'page.tsx' | sed 's|web/app/src/app||'`。

### 1.3 时序图与数据流（README:51-106）

仅描述 "用户上传 ZIP → Worker 解析 → Neo4j" 一条流。实际至少还有：

- Space 协同编辑流：Plate 编辑器 → Hocuspocus WS → Yjs 文档 → 后端持久化
  + revision 管理（`pkg/api/space/handler.go`、`deployments/hocuspocus/`）
- Draw V3 作图流：6 引擎（mermaid/d2/graphviz/drawio/plantuml/excalidraw）
  → 后端 render-internal 服务 + PlantUML/D2/Mermaid renderer 容器
- Skills / Tack / Agent 执行流：Skill 注册 → 任务编排 → Agent runtime
- Generation 流：generation-worker 容器 + `pkg/api/generation/handler.go`

注：旧 ZIP 流**仍然在运行**（pkg/api/upload、pkg/worker、generation-worker
均存在），不能写成"已废弃"，正确描述是"代码分析工作流是其中一条"。

### 1.4 API 列表（README:170-182）

README 列 10 条端点。实际 `pkg/api/router.go` 注册 15+ 个模块（每个模块下
若干 endpoint）：

- `auth`、`projects`（兼容历史名）、`jobs`、`observability` (API 端点仍在，
  Web 页删了)、`upload`、`graph`、`files`、`diagramset` (`/diagrams`)、
  `drawChat`、`docCollection` (`/document-collections` + `/documents`)、
  `generation`、`profile`、`artifact`、`space`、`workspace` (`/projects/:id/workspace`)、
  `agent` (`/agent/sessions` + `/agent/skills` + `/projects/:id/agent`)、
  `advisor`、`profile-card`

注：CLI 章节示例（`projects list / upload / analyze`）调用的就是后端 `/projects`
API。前端用 `/codesets` 是 UI 别名。需要明文说明这层。

### 1.5 目录结构（README:188-208）

README 列 7 个顶层 + `pkg/` 下 5 个子包。实际：

- 顶层 22 个目录（额外有 `benchmarks/`、`bugs/`、`docs/`、`errors/`、`node_modules/`、
  `perf-reports/`、`proto/`、`scripts/`、`skills/`、`tasks/`、`tests/`、
  `verification_docs/`、`原型设计/`、`设计参照/`）
- `pkg/` 18 个子包：`agent`、`analyzer`、`api`、`cache`、`coordination`、
  `diagramsets`、`exporter`、`generation`、`graph`、`ir`、`mcp`、`metrics`、
  `queue`、`rag`、`sandbox`、`spacebackfill`、`storage`、`worker`
- `cmd/` 实际有 `server`、`worker`、`cli`、`healthcheck`、`mcp`（不止 README 列的 3 个）

### 1.6 CLI 章节（README:233-255）

README 写："覆盖 Web 核心操作"。

实际 CLI 顶层命令只有 4 个：`auth`、`config`、`jobs`、`projects`。
**完全未覆盖** Space、Draw、Skills、Tack、Agent、Generation、Tasks、
Doc Collections 等绝大多数模块。

### 1.7 Docker 服务说明（README:212-229）

只提了 Postgres / Neo4j / MinIO / Prometheus / Grafana。

实际 compose 21 个服务，关键漏列：

- `redis`（缓存/队列）
- `hocuspocus`（Space 协同 WS 服务）
- `generation-worker`（生成任务 worker，端口 9094 metrics）
- `plantuml-server`（PlantUML 渲染）
- `d2-renderer`（D2 渲染）
- `mermaid-renderer`（Mermaid 服务端渲染）
- `worker-java-runtime` / `worker-rust-runtime`（多语言 worker runtime）
- `render-internal`（内部渲染聚合）

## 2. docs/access-pages.md 主要过时点

`docs/access-pages.md`（README 4 节链接的下一跳）同样未更新：

- 全部业务页面表（"一、业务页面"）仍写 `/projects/...`、`/observability`
- 没列任何 `/codesets/*` / `/diagram-sets` / `/skills` / `/tack` / `/tasks` /
  `/workbench` 等新页面
- Worker 诊断端点未列 `generation-worker:9094`
- 没有"已删除/已 redirect"的状态标注，新人无从判断现状

## 3. CLAUDE 已做的小修（working tree 状态，未 commit）

- 删除 README 顶部"项目承接关系"段（自引用链接）
- 修复 README 4.2 / 4.3 节内的 literal `\n` 字符串 → 真实换行
- 章节编号 7→9 跳号修复（9→8、10→9、11→10）

这些小修在 v1.1 重写后仍生效，整合进新 README。

## 4. CLAUDE 漏掉、codex 复审补充的问题（全部确认有效）

1. `docs/access-pages.md` 同步过时
2. `/observability` 页面已删除（不止过时，是不存在）
3. `/codesets/[id]/upload` 已 redirect
4. CLI 章节夸大覆盖范围
5. Docker 说明漏 6 个关键服务
6. 缺 codeset/project 术语映射说明
7. access-pages.md Worker 端点漏 generation-worker (9094)

## 5. CLAUDE 误判（codex 修正）

- "几十个 API 端点"措辞 OK，但 "tasks endpoint" 不准 —— 任务中心消费的是
  `/observability/*` + `/projects/:id/jobs` + `/generation/*` + `/agent/*`，
  不是独立 `/tasks` API。写文档时纠正。
- "时序图过时"应该写"只描述其中一条工作流"，不是"已废弃"，因为 ZIP→IR→Neo4j
  仍然在运行。

## 6. 现状证据来源

- 全部 page.tsx：`find web/app/src/app -name page.tsx`（56 项）
- compose 服务：`grep -E '^  [a-z][a-z0-9-]+:$' deployments/docker-compose.yml`
- API 模块：`grep -nE 'RegisterRoutes' pkg/api/`
- CLI 命令：`cmd/cli/main.go:11-16`
- Upload redirect：`web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx`
- 已删除 `/observability`：`find web/app/src/app -path '*observability*'` 无
  结果
- pkg 子包：`ls pkg/`（18 项）
- cmd 子包：`ls cmd/`（5 项）

codex 复审完整原报告: `/tmp/claude-1000/.../tasks/bt7ro60jo.output`（一次性，
未入库）。
