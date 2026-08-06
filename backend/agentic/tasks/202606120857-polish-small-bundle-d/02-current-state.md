# 现状分析

## 当前实现位置

1. Cody 全局助手提示词在 `pkg/agent/cody_prompt.go`，`NewCodyPromptBuilder` 使用 `buildCodyIdentitySection`；公共未登录 Cody 在同文件 `buildPublicCodyIdentitySection`。
2. QA HTTP 入口为 `pkg/api/graph/handler.go` 的 `AskQuestion`，同一 `POST /projects/:id/graph/qa` 按 `Accept: text/event-stream` 分为 SSE 与 JSON。SSE 走 `AskQuestionStreamUnified`，JSON 走 `Service.AskQuestion`。
3. 资产三件套迁移走 `internal/bootstrap/assetcore` step 注册表。`published_version_id` 分别位于 `diagram_sets`、`document_templates`、`diagram_templates`，当前只有 `diagram_sets` 模型 tag 带索引，三者均缺显式 FK 迁移。
4. 符号册截断在 `pkg/lexicon/symbol_annotator.go`，默认由 `DefaultSymbolFileLimit=400` 与 `DefaultSymbolTermLimit=1200` 组成，总默认 1600。`BuildResult` 与 artifact meta 已有 `SymbolTruncatedCount`，但没有配置入口和明确截断说明。
5. `asset.published` 在 `pkg/assets/publish_pointer.go` 用 `map[string]any` 发布；`pkg/events.Event.Payload` 是通用 map。暂未发现专门消费方。
6. 旧 JSON memory 导入在 `pkg/memory/store.go` 的 `ImportLegacyGlobal`。`OwnerIDFromLegacyString("global")` 会生成稳定 SHA1 伪 owner UUID；平台账户入口是 `internal/bootstrap/assetcore.PlatformOwnerID`，email 为 `platform@codescalpel.local`。
7. ADR 0022 第 2 节所说直连接缝在 `pkg/worker/worker.go`：分析成功后先发布 `analysis.completed`，再直接触发 `InsightsPrebuilder`、`LayoutPrecomputer`、`ArtifactDispatcher`，hooks 通过 `platform_events` 并行消费。

## 关键路径与上下游

- QA SSE 路径解析/创建真实 `conversation_id`，通过 `Engine.RunQA` 设置 `surface=qa`、`entity_id`、`user_id`、`conversation_id` 与 QA 工具白名单，统一 loop 因此能组装上下文并读写跨轮记忆。
- QA JSON 路径当前只复用鉴权和项目可读校验，后续回答仍走 RAG 或 text-to-Cypher，未使用 `conversation_id`，也不进入统一 loop 记忆路径。
- assetcore 在 AutoMigrate 之后、seed 之前运行，适合补充 PostgreSQL 不能靠 AutoMigrate 幂等表达的约束。
- memory 旧导入在 assetcore 之后运行，具备获取平台账户的时序条件。

## 已知问题

- 非 SSE QA 与 SSE 在上下文组装、记忆读写上不对齐。
- `published_version_id` 缺少外键和部分索引，数据库层无法防止悬挂发布指针。
- 符号册截断虽然有统计字段，但默认阈值不可配，且日志/产物说明不够显式。
- `asset.published` payload 没有类型定义，字段漂移只能运行时发现。
- legacy `global` memory owner 会被导入为伪用户 UUID，需要清洗并阻止复发。
