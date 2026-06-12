# 设计方案：M4 记忆一等化 P1

## 候选方案

### 方案 A：只替换 Cody 全局工具

只把 `GlobalMemoryStore` 改为 PG，保留 engine loop 的 `FileMemoryStore`。

- 优点：改动小。
- 缺点：仍保留 JSON 项目记忆，违反 ADR 的一等化和退役要求。

### 方案 B：新增 `pkg/memory`，Agent 侧做 PG adapter

`pkg/memory` 提供一等 store；`pkg/agent` 保留现有 `MemoryStore` 接口作为循环兼容层，用 adapter 转换旧 `MemoryEntry` 与新 `memory.Memory`。

- 优点：核心能力从 `pkg/agent` 拆出；现有 engine/API 调用面小幅改造；便于测试。
- 缺点：短期有 adapter 类型转换。

选择方案 B。

## 数据模型

新增 `internal/models.Memory`：

- `id uuid primary key default gen_random_uuid()`
- `scope varchar(16) not null`：`user` / `project`
- `owner_id uuid not null`
- `project_id uuid null`：project scope 必填
- `kind varchar(32) not null`：`preference` / `insight` / `correction` / `conclusion` / `note`
- `title text not null`
- `content text not null`
- `source varchar(16) not null`：`auto` / `confirmed`
- `embedding vector` 可空；启动期对 `memories.embedding` 对齐到 `vector(1024)`
- `meta jsonb`：保存导入幂等键、旧 tags/type/id 等兼容信息
- `last_used_at`、`use_count`、`created_at`、`updated_at`

索引：

- GORM tag 创建 `(owner_id, scope)`、`project_id`、`source`、`kind` 基础索引。
- 启动期补 PostgreSQL 专属索引：`idx_memories_embedding_hnsw`（embedding 非空，`vector_cosine_ops`）、`idx_memories_import_key`（`meta->>'import_key'` 部分唯一）。

## Store 设计

`pkg/memory.Store`：

- `Save(ctx, Memory) (Memory, error)`：校验 scope/project/owner/kind/source，写 PG；有 provider 时异步补写 embedding，provider 缺失跳过且不报错。
- `Promote(ctx, id, ownerID)`：把 `source` 升格为 `confirmed`。
- `Delete(ctx, id, ownerID)`：owner scoped 删除。
- `Search(ctx, Query)`：先尝试向量路径；provider 缺失、embed 失败、无向量命中时走关键词路径。排序始终 `confirmed` 优先。
- `List/ListAll/Touch`：服务 agent adapter 与 API。
- `ImportLegacyGlobal(ctx, basePath)`：扫描 `.code-scalpel/memories/global/<userID>/*.json`，按 `userID + 文件名` 构造 `meta.import_key` 幂等 upsert；最终断言导入后命中数 `>= 文件数`。

SQLite 单测不执行 PostgreSQL `<=>` SQL；store 会在非 postgres dialect 下用 Go 余弦计算模拟向量排序，覆盖双路语义。生产 PostgreSQL 使用 pgvector `embedding <=> ?`。

## Agent 工具设计

- `recall_memory` / `save_memory` 名称不变。
- 旧参数兼容：`type` 继续接受并映射到 ADR kind；`tags` 保存在 `meta.tags`。
- 新增参数：`scope`（默认 `user`）、`project_id`（project scope 必填）、`source`（默认 `confirmed`）。
- owner 解析：工具参数可传 `owner_id` / `user_id`；未传时沿旧语义回退为稳定平台用户 `global`，用于兼容现有 Cody 调用。

## 装配方案

- `cmd/server/main.go` AutoMigrate 加 `models.Memory`，对 `memories.embedding` 对齐 `1024`，补专属索引，运行 JSON 导入。
- `pkg/api/router.go` 创建 `pkg/memory.Store`，传入 generation embedding provider（无凭证则 nil）。
- `pkg/agent.Engine` 增加 `SetMemoryStore`，router 在构造后注入 PG adapter；删除 engine 内部 `NewFileMemoryStore` 初始化。
- `pkg/agent.CodyEngine` 不再保存 `GlobalMemoryStore`。
- 删除 `pkg/agent/global_memory.go` 与 `FileMemoryStore` 实现，只保留 agent 侧接口和 adapter。

## 垂直切片

1. 表模型与 `pkg/memory` store。
2. bootstrap：索引、维度对齐、旧 JSON 导入。
3. Agent adapter 与 platform tools 切换。
4. 删除旧 JSON store 与旧测试，补新测试。
5. 全量 build/test 与报告。

## 兼容性

- 工具名和旧 `title/content/type/tags/query/limit` 参数保持。
- `AGENT_MEMORY_PATH` 不再作为写入路径，只作为旧 JSON 导入源。
- 旧 JSON 文件保留不删。

## 回滚方案

- 代码回滚后旧 JSON 文件仍在盘上，可恢复旧写入路径。
- 数据库表保留不影响旧代码；必要时停止服务后手工保留/导出 `memories` 表。
- 启动期导入幂等，不会重复写入。

## 高风险附加要求

- 风险评估：新增表和启动迁移若失败会阻止服务启动；这是预期 fail-closed。
- 灰度建议：先在 staging 用旧 JSON 目录跑启动导入，核对导入计数与抽样查询，再切 production。
- 监控观察点：启动日志的导入计数、memory search fallback 日志、embedding 补写错误日志、`memories` 表行数与 embedding 非空比例。

## 验证方案

- 单测：store 保存/检索/升格/删除/导入/幂等/断言，tools 旧参数与 scope/project 参数。
- 构建：`GOCACHE=/tmp/go-build-cache go build ./...`。
- 全量测试：`GOCACHE=/tmp/go-build-cache go test ./...`。
