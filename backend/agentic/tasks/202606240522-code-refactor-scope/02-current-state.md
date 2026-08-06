# 02 现状分析

## 文档信息

- Task ID: 202606240522-code-refactor-scope
- 需求标题: 代码结构重构前范围划分
- 日期: 2026-06-24
- 负责人: Codex

## 1. 输入约束

### 1.1 领域词表约束

`CONTEXT.md` 已确认以下主干语义：

- Codeset / Project 是代码语义分析输入。
- 资产模型以 Bucket、资产模块、Market、Fork/Reference、Publish/Unpublish 为主干。
- 统一 Agent Harness 是单一 tool-use 循环与全轨迹会话存储。
- Composer 统一处理 `@` 引用与 `/` 命令。
- IR 与图谱地图是语义分析产物主干。
- Profile 是产物流水线中的项目画像，不应与 pprof profile 命名混淆。

### 1.2 ADR 约束

- ADR 0013 / 0019: 资产 owner / visibility / publish / fork 必须走统一内核。
- ADR 0016: Draw / QA / Cody 等 AI 后端应收敛到统一 Agent Harness；旧 bespoke 路只可作为已验证后的残留清理对象。
- ADR 0020: 四产物流水线和术语册是后续主干，不应删。
- ADR 0021-0027: 图谱地图与 Cards 是同一 Graph View Variant 的表现，不应回到多套互相分叉的图谱事实源。

## 2. 规模观察

### 2.1 后端集中区

按 Go 文件数量和行数观察：

- `pkg/agent` 文件数最多，承担统一 Agent Harness、tool registry、session、contextmanager、Cody、skill runtime 等多种职责。
- `pkg/api/graph` 是 API 层最大模块之一，混有 graph 查询、map geojson、QA panels、analysis、bookmark、DTO 等。
- `pkg/graph/neo4j` 被大量包直接 import，说明底层存储 adapter 暴露过宽。
- `pkg/api/doccreation/service.go`、`pkg/api/graph/service.go`、`pkg/graph/neo4j/client.go` 等文件超过 2000 行，是明显的 Locality 风险点。
- `internal/models` 与 `internal/bootstrap` 文件数接近，分别承载大量模型和启动迁移/seed 逻辑。

### 2.2 前端集中区

- `web/app/src/app/(dashboard)/codesets/[id]/graph` 同时保留 `map`、`cards`、`_v2`、`_legacy`。
- `graph/page.tsx` 注释已明确 `_v2` / `_legacy` 只剩隐藏逃生口 `?engine=rf|g6`。
- `workbench/draw/page.tsx` 已硬切单引擎，旧 `?engine=` 入口命中即 404。
- `graph-templates`、`analysis-templates`、`graph-db` 目录多为 redirect 兼容壳。
- `studio` 作为路由仍存在，但 CONTEXT 已将旧 Studio 概念作废并改为 Bucket。

### 2.3 脚本与入口

- `cmd/cli` 保留 legacy offline analysis flags。
- `cmd/spike-jdt`、`cmd/spike-rust` 是 spike 入口。
- `scripts/` 混合 smoke、verify、perf、migrations、legacy、samples、node package。
- `scripts/draw-v2-*`、`scripts/studio-browser-smoke.mjs` 等脚本与当前主干命名漂移。

## 3. 关键证据

| 证据 | 含义 |
| --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` 注释 | `_v2` / `_legacy` 已下线 UI，只剩隐藏逃生口 |
| `web/app/src/app/(dashboard)/workbench/draw/page.tsx` | Draw 已硬切单引擎，旧 engine 参数直接 404 |
| `web/app/src/app/(dashboard)/graph-templates/*` | 明确 deprecated，redirect 到 `/diagram-sets` |
| `web/app/src/app/(dashboard)/analysis-templates/page.tsx` | 明确分析模板已并入 `/skills` |
| `web/app/src/app/(dashboard)/graph-db/*` | 多数页面只是 redirect 到 `/codesets/[id]/*` |
| `pkg/api/drawchat/service.go` | 注释说明旧 provider.Complete 单发路径已删，Run 一律走统一循环 |
| `pkg/api/studio/handler.go` | `/studio/assets` 仍作为 Bucket 草稿盘入口存在，命名与 CONTEXT 漂移 |
| `cmd/cli/main.go` / `legacy_analysis.go` | CLI 同时承担平台命令与 legacy offline analysis |
| `pkg/agent/context_manager.go` + `pkg/agent/contextmanager/` | 同名近义 Module 并存，interface 漂移 |
| `go list` import | `pkg/assets` 被广泛使用，具备 Leverage；`pkg/graph/neo4j` 被过多上层直接触达 |

## 4. 现状问题

### 4.1 主干 Module 正在变深，但旧路径未清

统一 Agent Harness 和资产内核已具备明确方向，但旧命名、旧路由、旧脚本和旧 escape hatch 仍挂在主路径附近。它们增加了阅读成本，但不是全部都能直接删除；需要冷却期和症状级验证。

### 4.2 一些 Module 的 interface 太宽

`pkg/api/router.go` 不是单纯 router，而是 provider registry、agent tools、routine handlers、render proxy 等总装配地。调用者要理解太多实现细节，Module 深度不足。

### 4.3 存储 adapter 直接泄露

`pkg/graph/neo4j` 被大量上层 Module 直接 import。Graph View Variant、QA、artifact、lexicon、MCP、worker 等都知道 Neo4j adapter，缺少更高层的 graph fact/query seam。

### 4.4 前端 graph surface 同路由多实现并存

MapLibre 是默认，Cards 是正式变体，`_v2` 和 `_legacy` 是隐藏逃生口。保留时间过长会使测试、依赖、bundle 和认知成本持续膨胀。

### 4.5 术语命名没有完全跟上领域决策

Studio 已作废但代码和文案仍大量出现 `studio`；Profile 同时指 pprof 上传和项目画像，容易制造误解；graph-db 旧入口与 codeset 子页面重叠。

## 5. 现状结论

当前项目不是“目录乱到需要推倒重来”，而是处在多次大 arc 后的过渡态：主干方向已经清晰，最大问题是旧路径未退役、seam 未加深、命名未收口。后续重构应按“先删兼容壳，再加深主干 seam，再搬迁命名”的顺序推进。
