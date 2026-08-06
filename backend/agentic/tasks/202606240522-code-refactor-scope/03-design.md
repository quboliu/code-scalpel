# 03 方案设计

## 文档信息

- Task ID: 202606240522-code-refactor-scope
- 需求标题: 代码结构重构前范围划分
- 日期: 2026-06-24
- 负责人: Codex

## 1. 设计原则

- 不按目录洁癖重排，按 Module 的 Interface、Depth、Leverage、Locality 做判断。
- accepted ADR 是约束，不重新推翻主干方向。
- 先删除明确废弃的兼容壳，再加深主干 seam，最后做命名搬迁。
- 每个后续实现切片都必须有独立验证，不把 graph、agent、asset、frontend 四条线揉成一个 mega diff。

## 2. 分类模型

| 分类 | 含义 | 后续动作 |
| --- | --- | --- |
| 保留并深化 | 主干 Module，符合领域方向，但 interface 可继续收窄 | 抽 seam、拆实现、补 contract test |
| 冻结后删除 | 已有替代主干，只剩兼容/逃生/旧书签 | 先列清单，验证无入口后删除 |
| 搬迁/改名 | 语义仍有价值，但命名与 CONTEXT 漂移 | 先新名并行，再迁移调用，最后删旧名 |
| 不碰 | 当前虽不完美，但与重构目标无关或风险过高 | 后置 |

## 3. 保留并深化

| Module | 原因 | 深化方向 |
| --- | --- | --- |
| `pkg/assets` | 已承载 owner / visibility / publish / fork 的统一语义，被广泛复用 | 继续把手写 visibility/fork 谓词收敛进该 Module |
| `pkg/agent` + `pkg/agent/contextmanager` | ADR 0016 主干，统一 Agent Harness 已落地 | 合并上下文压缩 seam，整理 tools registry，减少顶层包混杂 |
| `pkg/composerctx` | Composer Context Resolution 是跨 surface 主干 | 强化为各 AI surface 唯一上下文解析入口 |
| `pkg/artifact` + `pkg/lexicon` | ADR 0020 主干，四产物流水线与术语册 | 保留，后续按 artifact track 拆内部实现 |
| `pkg/graph/layout` / `pkg/graph/maptile` | 图谱地图 accepted ADR 主干 | 保留，继续作为 MapLibre / Cards 共享事实层 |
| `pkg/ircontract` | IR 良构契约单一检测来源 | 保留，防止测试与写入门分叉 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/map` | 默认 Graph View Variant | 保留，作为 graph 主 surface |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards` | 正式 Graph View Variant | 保留，但必须确保只做 view projection，不 fork 事实源 |

## 4. 冻结后删除候选

| 候选 | 证据 | 删除条件 |
| --- | --- | --- |
| `web/app/.../graph/_legacy` | graph dispatcher 注释称只剩 `?engine=g6` 隐藏逃生口 | MapLibre/Cards 对等验收后删除逃生口与测试引用 |
| `web/app/.../graph/_v2` | graph dispatcher 注释称只剩 `?engine=rf` 隐藏逃生口 | 同上，先删 engine 参数入口，再删目录 |
| `web/app/.../graph-templates` | 文件注释明确 deprecated，redirect 到 `/diagram-sets` | 搜索外部入口与 docs 引用为 0 后删除 |
| `web/app/.../analysis-templates` | 已并入 `/skills`，当前仅 redirect | 搜索导航/链接引用为 0 后删除 |
| `web/app/.../graph-db` | 大量页面 redirect 到 `/codesets/[id]/*` | 统一入口文档确认不再承诺 graph-db 后删除 |
| `cmd/cli` legacy offline flags | CLI 主命令已平台化，但仍自动 fallback 到 legacy flags | 先加显式 `analyze-offline` 或移入 `cmd/ir-inspect`，再删隐式 fallback |
| `scripts/draw-v2-*` | Draw 页已硬切单引擎，脚本仍围绕 v2 阶段 | 确认无 CI/文档引用后归档或删除 |
| `scripts/studio-browser-smoke.mjs` | Studio 概念已迁为 Bucket | 改为 Bucket smoke 或删除 |

## 5. 搬迁/改名候选

| 当前命名 | 目标命名 | 理由 |
| --- | --- | --- |
| `/studio` / `pkg/api/studio` / `api.studio` | `/bucket` / `pkg/api/bucket` / `api.bucket` | CONTEXT 已废弃 Studio，Bucket 是草稿暂存桶 |
| `profile` pprof 上传模块 | `runtimeprofile` 或 `pprofprofile` | 避免与项目画像 Profile 混淆 |
| `pkg/api/drawchat` | `pkg/api/drawagent` 或并入 `pkg/api/agent` surface adapter | DrawChat 现在是统一 Harness 的 surface adapter，不再是独立 bespoke 管线 |
| `pkg/api/doccreation` | `pkg/api/docworkbench` 或拆为 `document-generation` adapter | 当前 service 太宽，混合 Plan / Proposal / Distillation / web search |
| `pkg/api/graph` | `graph surface adapter` + `graph query/read model` 分离 | API 层不应承载所有 graph 读模型和 map 构造 |

## 6. 需要加深的 seam

### 6.1 Graph fact/query seam

问题：`pkg/graph/neo4j` 被太多上层直接 import，Neo4j adapter 成为事实上的公共 interface。删除测试显示复杂度不会消失，而会散落在调用者里。

方案：引入更深的 graph facts/read-model Module，封装“Graph View Variant、QA、artifact、lexicon、MCP”共同需要的 query interface。Neo4j 只作为 adapter。

收益：Neo4j 查询 Locality 提升，Cards/Map/QA 不再各自拼底层查询，测试可对 read-model interface 做 contract。

### 6.2 Agent runtime seam

问题：`pkg/agent` 顶层包同时包含 loop、session、Cody 展示、context window、compact strategy、tools registry、subagent、skill runtime。`pkg/agent/contextmanager` 与顶层 `context_manager.go` / `compact.go` 并存。

方案：先整理命名和 ownership，形成 runtime、conversation、contextmanager、tools 四个内部 seam。不要先搬目录，先让 interface 变小。

收益：统一 Harness 的 Depth 提高，后续 Draw / QA / Cody surface adapter 更容易测试。

### 6.3 API composition seam

问题：`pkg/api/router.go` 既是 router，也是 provider registry、tool registry、routine handler、render proxy 装配器。

方案：按 composition root 切出 builder：LLM provider builder、agent runtime builder、surface handler builder、render proxy builder。router 只保留路由挂载。

收益：server 启动 Locality 提升，新增 surface 不必编辑千行 router。

### 6.4 Asset naming seam

问题：Bucket 语义已确立，但代码仍使用 studio。直接全局替换风险大，因为 API 路由和前端链接可能承担旧书签兼容。

方案：新增 Bucket handler/client/route 作为 canonical，保留 `/studio` redirect 或 alias 一个周期，最后删旧命名。

收益：领域词表与代码一致，降低新人误读。

## 7. 后续执行切片

| 顺序 | 切片 | 类型 | 内容 | 验证 |
| --- | --- | --- | --- | --- |
| R1 | 删除前端 redirect 兼容壳 | A | `analysis-templates`、`graph-templates`、部分 `graph-db` | route drift、前端 typecheck、链接搜索 |
| R2 | 清理 graph `_legacy` / `_v2` 逃生口 | A | 删除 hidden engine 参数与旧目录 | Graph map/cards 冒烟、相关测试迁移 |
| R3 | Bucket 命名迁移 | A/P 视接口而定 | 新增 canonical `/bucket`，旧 `/studio` alias 冷却 | API 与前端 smoke，旧链接兼容验证 |
| R4 | API composition root 拆分 | A | 拆 `pkg/api/router.go` 装配逻辑 | `go test ./pkg/api/...`，server build |
| R5 | Agent contextmanager 收口 | A | 合并顶层 compact/context manager 与子包职责 | `go test ./pkg/agent/...` |
| R6 | Graph read-model seam | A/P 视接口而定 | 把上层对 Neo4j 的直接依赖收敛到 read-model | graph/QA/artifact/lexicon 测试 |
| R7 | CLI legacy offline 分离 | A | 隐式 fallback 改显式命令或移到专用入口 | CLI tests、手动 help 验证 |
| R8 | scripts 分类归档 | S/A | draw-v2/studio 旧脚本归档或删除，README 更新 | `rg` 引用检查 |

## 8. 不建议现在做

- 不建议先大规模移动 `pkg/api/*` 目录：文件搬家会制造大 diff，却不提升 interface 深度。
- 不建议先修 Dependabot：后续删除旧 graph/draw/studio 路径可能自然移除部分依赖。
- 不建议把所有旧兼容路由一次删完：需要先确认导航、文档、测试和用户书签承诺。
- 不建议把 `skills/` 与 dev-time skill 合并：AGENTS 已明确二者是独立命名空间。

## 9. 结论

后续代码重构应从低风险删除兼容壳开始，然后处理 API composition root 和 Agent/Graph 两个深 seam。真正的大收益不是“目录更好看”，而是让调用者少知道实现细节，让测试穿过更小的 interface。
