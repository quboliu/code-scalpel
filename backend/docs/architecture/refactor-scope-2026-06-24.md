# 代码重构范围划分（2026-06-24）

本文档是后续代码重构的范围基线。它回答三个问题：

- 哪些 Module 是主干，必须保留并深化。
- 哪些 Module / 路由 / 脚本只是历史兼容，后续可以冻结后删除。
- 哪些语义仍有价值，但命名或位置应迁移。

本轮不直接改产品代码。后续每个切片需单独任务、单独验证、单独提交。

## 1. 结论先行

Code Scalpel 当前不是“需要推倒重来”的状态，而是多轮大 arc 后的过渡态：主干方向已经清楚，残留问题主要是旧路未退役、底层 adapter 暴露过宽、composition root 太胖、命名没有完全跟上 CONTEXT。

优先顺序应为：

1. 删除或冻结明确 deprecated 的兼容壳。
2. 收口 `pkg/api/router.go` 这类 composition root。
3. 加深 Agent runtime 与 Graph read-model 的 seam。
4. 最后做 Bucket / Profile / DrawAgent 等命名迁移。

## 2. 保留并深化

这些 Module 是产品主干，不应在重构中删除。

| Module | 判断 | 后续深化 |
| --- | --- | --- |
| `pkg/assets` | ADR 0019 的统一资产内核；被 20+ 处复用，有明确 Leverage | 继续收敛 owner / visibility / publish / fork 谓词 |
| `pkg/agent` | ADR 0016 的统一 Agent Harness 主干 | 拆清 runtime / conversation / contextmanager / tools 的 internal seam |
| `pkg/agent/contextmanager` | CC 风格 windowing / compact / cache 主路径 | 与顶层 `compact.go`、`context_manager.go` 做职责收口 |
| `pkg/composerctx` | Composer Context Resolution 的后端主路径 | 作为 Cody / Draw / Doc / QA 的唯一 `@` 引用解析 Module |
| `pkg/artifact` | ADR 0020 四产物流水线主干 | 按 track 拆内部实现，但 interface 不应扩散 |
| `pkg/lexicon` | 术语册引擎主干 | 保留，后续与 artifact track 契约绑定 |
| `pkg/ircontract` | IR 良构契约检测单一来源 | 保留，防止写入门和测试契约分叉 |
| `pkg/graph/layout` / `pkg/graph/maptile` | 图谱地图 accepted ADR 主干 | 继续作为 MapLibre / Cards 共用事实层 |
| `web/app/.../graph/map` | 默认 Graph View Variant | 保留 |
| `web/app/.../graph/cards` | Cards Graph View Variant | 保留，但不得形成第二套事实解释 |
| `skills/` | 产品内置 skill 注册表 | 保留，继续与 dev-time skill 路径隔离 |

## 3. 冻结后删除候选

这些内容已有替代主干，当前主要承担旧书签、隐藏逃生口或历史阶段脚本。建议后续逐项删除，不要一次性混进大重构。

| 候选 | 当前证据 | 动作 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy` | `graph/page.tsx` 注释称 G6 只剩 `?engine=g6` 隐藏逃生口 | Map/Cards 对等后删除 engine 入口与目录 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2` | `graph/page.tsx` 注释称 React Flow 只剩 `?engine=rf` 隐藏逃生口 | 同上 |
| `web/app/src/app/(dashboard)/graph-templates` | 文件注释明确 Deprecated，并 redirect 到 `/diagram-sets` | 搜索引用为 0 后删除 |
| `web/app/src/app/(dashboard)/analysis-templates` | 注释说明已并入 `/skills` | 搜索引用为 0 后删除 |
| `web/app/src/app/(dashboard)/graph-db` | 多数页面 redirect 到 `/codesets/[id]/*` | 确认 docs/nav 不再承诺后删除 |
| `cmd/cli` 隐式 legacy flags | `main.go` 对未知或 `-flag` 自动走 `runLegacyAnalysisCLI` | 改显式命令后删除隐式 fallback |
| `scripts/draw-v2-*` | Draw 页面已硬切现役 Workbench Draw，脚本仍为 v2 阶段 | 已在 `202606240626-clean-old-draw-studio-smokes` 删除；历史记录保留在任务/访谈文档 |
| `scripts/studio-browser-smoke.mjs` | Studio 概念已迁移为 Bucket，且脚本仍打旧 `/projects/:id/studio` | 已在 `202606240626-clean-old-draw-studio-smokes` 删除；真正 Bucket smoke 留给 R7 命名迁移 |

## 4. 搬迁 / 改名候选

这些不是“无用代码”，问题是命名与领域词表漂移。

| 当前 | 目标 | 说明 |
| --- | --- | --- |
| `/studio`、`pkg/api/studio`、`api.studio` | `/bucket`、`pkg/api/bucket`、`api.bucket` | Studio 已作废；Bucket 才是草稿暂存区 |
| `profile` pprof 上传模块 | `runtimeprofile` 或 `pprofprofile` | 避免与项目画像 Profile 混淆 |
| `pkg/api/drawchat` | `pkg/api/drawagent` 或 Agent surface adapter | 已走统一 Harness，不再是独立 bespoke 管线 |
| `pkg/api/doccreation` | `pkg/api/docworkbench` 并拆细 | 当前 service 混合 Plan / Proposal / Distillation / web search |
| `graph-db` 前端路由 | 删除或改为 codeset 子页面入口 | 与 `/codesets/[id]/*` 重复 |

命名迁移不要直接全局替换。推荐做法是先新增 canonical 路径和类型，再保留旧 alias 一个冷却期，最后删除旧名。

## 5. 需要加深的 seam

### 5.1 Graph read-model seam

问题：`pkg/graph/neo4j` 被大量上层直接 import。Graph API、QA、artifact、lexicon、MCP、worker 都知道 Neo4j adapter，说明存储实现泄露到多个调用者。

目标：建立更高层的 graph facts/read-model Module，让 MapLibre、Cards、QA、artifact、lexicon、MCP 依赖同一个 graph query interface；Neo4j 退回 adapter 角色。

收益：query 逻辑 Locality 提升，Graph View Variant 不会各自解释事实源。

### 5.2 Agent runtime seam

问题：`pkg/agent` 顶层包承担 runtime、context window、compact strategies、conversation store、Cody 展示、tools registry、skill runtime、subagent 等职责；同时存在顶层 `ContextManager` 和子包 `contextmanager`。

目标：先收窄 interface，再考虑目录移动。建议形成四个内部 seam：

- runtime loop / round / session
- conversation store / message tree
- contextmanager / compaction / cache
- tool registry / tool adapters

收益：Draw / QA / Cody surface adapter 更容易验证；context 压缩不再有两套概念。

### 5.3 API composition root seam

问题：`pkg/api/router.go` 既挂路由，也组装 LLM provider、agent engine、tool registry、routine handlers、render proxy。这个 Module 的 interface 接近实现本身，Depth 不够。

目标：拆出 builder：

- provider builder
- agent runtime builder
- surface handler builder
- render proxy builder
- routine automation builder

收益：新增 surface 或 provider 时不必编辑千行 router，server 启动测试更容易。

### 5.4 Doc Workbench seam

问题：`pkg/api/doccreation` 是大文件集中区，service 混合了 Plan、Proposal、Distillation、Paradigm、web search、agent runner 等职责。

目标：先按 Document / Plan / Proposal / Distillation / Web Evidence 拆内部 seam，不急着搬包。

收益：Document 创作的测试 surface 更贴近领域行为，而不是穿过巨型 service。

## 6. 推荐执行顺序

| 顺序 | 切片 | 理由 |
| --- | --- | --- |
| R1 | 删除前端 redirect 兼容壳 | 风险低，能快速减少入口噪声 |
| R2 | 删除 graph `_legacy` / `_v2` 逃生口 | 收敛图谱主 surface，减少测试与 bundle 负担 |
| R3 | 清理 draw-v2 / studio 旧脚本 | 已完成；删除旧可执行 smoke 入口，减少维护误导 |
| R4 | 拆 `pkg/api/router.go` composition root | 提升后续后端重构 Locality |
| R5 | Agent contextmanager 收口 | 统一 Harness 主干变深 |
| R6 | Graph read-model seam | 收敛 Neo4j 泄露，支撑 Map/Cards/QA/artifact |
| R7 | Bucket 命名迁移 | 领域词表与代码一致，但涉及前后端和兼容路由，放在 seam 稳定后 |
| R8 | Doc Workbench 内部 seam | 大文件拆分，避免 doccreation 继续膨胀 |

## 7. 每个切片的最低验证

| 切片类型 | 最低验证 |
| --- | --- |
| 删除前端路由 | `rg` 引用检查、`npm` typecheck/test、实际访问替代路由 |
| 删除旧 graph engine | MapLibre/Cards 桌面和移动冒烟、相关 graph tests 更新 |
| 后端 composition root | `go test ./pkg/api/...`、server build |
| Agent runtime | `go test ./pkg/agent/...`，重点 tool_use/tool_result 配对与 context compaction |
| Graph read-model | `go test ./pkg/api/graph/... ./pkg/graph/... ./pkg/artifact/... ./pkg/lexicon/...` |
| 命名迁移 | 旧路径兼容验证、新路径 smoke、前端 API client 测试 |

## 8. 明确不做

- 不把 `skills/` 改成 dev-time skill 目录。
- 不把 accepted ADR 推倒重写。
- 不把所有 `pkg/api/*` 机械搬到一个新目录。
- 不在第一轮修 Dependabot。
- 不在一个 commit 中同时删除旧 graph、改 agent、改 asset、改 doccreation。

## 9. 下一步建议

下一步可以直接开 R1：删除前端 redirect 兼容壳。它风险最低，能建立第一轮重构验证节奏。若用户想先打更深的后端基础，则开 R4：拆 `pkg/api/router.go` composition root。
