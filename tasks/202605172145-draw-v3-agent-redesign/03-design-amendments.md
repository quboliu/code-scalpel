# 03 设计修正记录 —— 实施前置探查后的对齐

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 日期: 2026-05-17
- 触发原因: 实施前 Explore agent 摸基础设施后，发现 03-design.md 中 7 处与项目实际惯例不符的假设
- 处置: 保留 03 主文档不动以保历史可追溯；本文件作为「设计 → 实施」的对齐补丁

## 1. 偏差对照表

| # | 03 原设计 | 项目实际 | P1 处置 | 说明 |
| --- | --- | --- | --- | --- |
| 1 | pgvector 默认安装 | `postgres:16-alpine`，无 pgvector | **直接上 pgvector**（用户确认） | docker-compose 镜像换 `pgvector/pgvector:pg16`，启动时 `CREATE EXTENSION IF NOT EXISTS vector` |
| 2 | 手写 SQL migration | GORM `AutoMigrate` 为主，`scripts/migrations/*.sql` 仅存档 | **按惯例用 AutoMigrate** | 新表加入 `cmd/server/main.go` 的 AutoMigrate 列表；索引 / 扩展 / 一次性 SQL 用 `db.Exec` 在 AutoMigrate 前 / 后执行 |
| 3 | `pkg/agent/skills/draw/skill.go` 注册 | 项目惯例：`./skills/<slug>/SKILL.md` + YAML frontmatter；6 个已有 skill | **改建 `./skills/draw_agent/SKILL.md`** | 系统提示作为 Markdown 持有，前端 / 后端通过 `LoadSkillsFromDir` 加载 |
| 4 | Tool 接口入参 `json.RawMessage` | 实际 `map[string]any` + `IsReadOnly` / `IsConcurrencySafe` / `Validate` 等方法 | **按现有 Tool interface 实现** | 8 个工具改按项目接口签名 |
| 5 | Job 加 `JobType` 字段 | Job 仅用 `Language` 区分（专长 worker 模型） | **新加 `JobType` 字段 + 默认 `code_analysis`** | 不破坏现有路径；diagramset 走 `JobType=diagramset_index` |
| 6 | 闲时调度 CPU 阈值 | 队列纯 FIFO、`SELECT FOR UPDATE SKIP LOCKED`、无 priority | **加 `Priority INT` 列**（diagramset_index = 9 / 默认 5） | CPU 阈值后置不做；按优先级 + created_at 出队即可 |
| 7 | `pkg/diagramsets/` 总包 | 惯例：`internal/models/` + `pkg/api/<resource>/` 分层 | **拆分**：领域模型走 `internal/models/`，API 层走 `pkg/api/diagramset/`，索引器走 `pkg/diagramsets/`（仅领域服务，不暴露 HTTP） | 与现有 `template/`、`job/`、`graph/` 等保持同构 |

## 2. 关键架构调整：indexer 独立于 worker

03 原设计假设：在 `pkg/worker` 里新增 `diagramset_index` job 类型。

实际探查后发现：

- `pkg/worker.Worker` 是「按语言专职化」的（每个实例持有 `analyzer Analyzer` + `language string`），不是通用 job dispatcher
- 强行往里塞 diagramset 任务会污染单一职责，且 Worker 的 sandbox / neo4j / graphWriteLimiter 等依赖与 diagram 索引完全无关

**调整**：

- 不动 `pkg/worker`
- 新建 `pkg/diagramsets/indexer.go`，作为独立的领域服务
- 通过 `router.StartBackgroundTasks(ctx)` 拉起一个独立 goroutine 周期轮询 `jobs WHERE job_type='diagramset_index' AND status='pending' ORDER BY priority, created_at`
- 复用现有 `pkg/queue` 的入队 API（同表，不同 JobType）

## 3. 影响范围补充

| 文件 | 03 原写 | 修正 |
| --- | --- | --- |
| `pkg/agent/skills/draw/*` | 整套 Go 包 | 改为 `./skills/draw_agent/SKILL.md` + `pkg/api/draw/tools/*.go`（实际工具走 Tool interface 注册到 `ToolRegistry`） |
| `pkg/diagramsets/` | model / repo / service / indexer / style_features | 拆分：model → `internal/models/diagram_set.go`，service / repo → `pkg/api/diagramset/service.go`，indexer / style_features → `pkg/diagramsets/` |
| `pkg/worker/jobs/diagramset_index.go` | 新建 | **取消**，改用独立 goroutine 模式 |
| `migrations/00xx_*.sql` | 4 份手写 SQL | **取消**，AutoMigrate + 单次 `db.Exec("CREATE EXTENSION ...")` |
| `cmd/api` 路由 | 笼统 | 具体写：`pkg/api/router.go` 的 `registerV1Routes` 中按现有 `templateHandler.Register(rg)` 模式新增 `diagramHandler.Register(rg)` |

## 4. 依赖增减

| 项 | 决定 |
| --- | --- |
| `github.com/pgvector/pgvector-go` | **新增**，用于 `pgvector.Vector` GORM 类型映射 |
| `react-resizable-panels` | 保持原计划（P3 引入） |
| 其它 Go 依赖 | 无新增 |

## 5. 环境变量调整

| 变量 | 03 原值 | 修正 |
| --- | --- | --- |
| `DIAGRAMSETS_VECTOR_BACKEND` | 二选一 `pgvector` / `appcosine` | **取消**，P1 直接走 pgvector；保留代码注释「后续可加 backend abstraction」 |
| `DIAGRAMSETS_INDEX_QUIET_CPU_THRESHOLD` | 0.5 | **取消**，简化为单一优先级 |
| 其它 | 不变 | — |

## 6. 验收影响

- A5 / A6 不变（验收标准面向能力，不面向实现）
- 03 §11 V4 / V5 检索验证：因走 pgvector 真索引，性能数字会比 appcosine fallback 好一个数量级，调高基线（relevance@5 ≥ 0.8 / 风格重叠 ≥ 60% 保留）

## 7. 决策依据

- pgvector 选择：用户在 2026-05-17 明确选「P1 直接上 pgvector」
- 其余 6 项：实施前 Explore agent 探查报告，对齐项目现有惯例，不打破既有架构

## 8. 不影响项

- Draw V3 模块边界（`_v3/` 平行 V2）
- @ 引用语法与解析路径
- DrawAgent 工具集合内容（仍 8 个）
- 三栏弹性布局 + 视觉规范
- 回滚方案（V2 路径保留）
- Phase 拆分与排期估算
