# 需求分析：M4 记忆一等化 P1

## 背景

ADR 0022 要求把现有 JSON 文件记忆提升为一等平台能力。当前实现有两条文件路径：`pkg/agent/memory.go` 的项目级 `FileMemoryStore`，以及 `pkg/agent/global_memory.go` 的用户级 `GlobalMemoryStore`；Cody 的 `save_memory` / `recall_memory` 工具只接后者，并且用固定 `global` 用户目录，无法表达真实用户或项目级记忆。

## 目标

- 新增 `pkg/memory`，以 PostgreSQL `memories` 表承载用户级与项目级记忆。
- 表字段、索引、`embedding vector(1024)` 可空能力按 ADR 0022 §二-1 实施；向量补写异步，不阻塞主写入。
- 检索提供双路：embedding provider 可用且有向量时向量优先；provider 不可用、查询嵌入失败或数据未补写时走关键词回退；`confirmed` 永远优先于 `auto`。
- Agent memory 工具保持工具名和原有语义，新增 `scope` / `project_id` 参数，支持项目级记忆。
- 退役 `GlobalMemoryStore` 和 JSON 全局工具路径；router/cmd 装配改为 PG store。
- 启动期一次性导入 `.code-scalpel/memories/global/<userID>/*.json` 到 `memories` 表，幂等键为 `userID + 文件名` 写入 `meta`，导入计数断言 fail-closed，原文件保留。
- 补单测：Store 双路检索与 confirmed 优先、升格、导入幂等与断言、工具参数兼容，禁止 `t.Skip`。
- 按用户要求执行 `GOCACHE=/tmp/... go build ./...` 与 `GOCACHE=/tmp/... go test ./...`；不运行 git / docker。

## 非目标

- 不实现 ADR 0022 P2/P3 的事件总线、scripts/hooks、流水线结论自动写项目记忆和前端 `/tack/memory` 交互。
- 不删除迁移后的旧 JSON 文件。
- 不引入新的外部服务或 docker 验证栈。

## 用户故事

- 作为用户，我通过 `save_memory` 保存偏好后，新会话可用 `recall_memory` 找回该偏好。
- 作为用户，我可以把记忆标记为项目级，后续该项目上下文优先召回该项目记忆。
- 作为系统，embedding provider 缺失时仍可按关键词检索，不能因智能层缺席而失能。
- 作为运维，启动时旧 JSON 记忆必须完整导入到 PG；导入断言失败时服务不得带病启动。

## 输入输出

- 输入：现有 memory 工具调用参数、`AGENT_MEMORY_PATH` 下旧 JSON 文件、可选 embedding provider。
- 输出：`memories` 表记录、工具返回的记忆列表、导入统计与验证报告。

## 影响范围

- 数据模型：新增 `internal/models.Memory`。
- 存储：新增 `pkg/memory`。
- Agent：`pkg/agent` 的 memory adapter、loop recall、Cody 装配。
- 工具：`pkg/agent/tools/platform.go` 与注册依赖。
- 启动：`cmd/server/main.go` AutoMigrate、pgvector 维度对齐、JSON 导入。
- 测试：`pkg/memory`、`pkg/agent/tools`、`pkg/agent` 旧文件记忆测试清理。

## 风险与约束

- 数据库新增表和启动迁移属于高风险变更，必须 fail-closed。
- pgvector 列宽按 ADR 固定为 `1024`，不能复用当前 diagram embedding 的可配置默认 `1536`。
- 测试环境不能依赖真实 PostgreSQL / docker，因此单测需使用 sqlite 覆盖 store 语义，同时保留 PostgreSQL 运行时 SQL。
- 用户明确禁止运行 git/docker。

## 验收

- `pkg/memory` 提供写入、删除、升格、检索双路、异步向量补写和导入。
- `save_memory` / `recall_memory` 名称不变，旧参数仍可用，新参数支持项目级记忆。
- `GlobalMemoryStore` 与 JSON 全局工具装配被移除。
- 单测覆盖指定场景且无 `t.Skip`。
- `go build ./...` 与 `go test ./...` 全量通过，或如实记录不可闭环阻塞。
