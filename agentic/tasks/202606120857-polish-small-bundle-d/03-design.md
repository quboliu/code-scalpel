# 方案设计

## 候选方案

- QA JSON 对齐：
  - 方案 A：删除 JSON 路径，只保留 SSE。违反用户要求，不采用。
  - 方案 B：JSON 路径直接调用统一 QA stream，再把事件折叠成原 `QAResponse`。能复用 SSE 的鉴权后上下文、会话和记忆路径，采用。
  - 方案 C：在旧 RAG/Cypher 路径重写记忆接线。重复实现，风险更高，不采用。
- 资产 FK：
  - 方案 A：只改 GORM tag。AutoMigrate 对存量 FK 幂等不可控，不采用。
  - 方案 B：新增 assetcore step，用 PostgreSQL `IF NOT EXISTS`/`pg_constraint` guard。采用。
- legacy memory 清洗：
  - 方案 A：只改导入逻辑。不能修复既有脏数据，不采用。
  - 方案 B：新增 bootstrap 幂等清洗 + 修正导入逻辑。采用。

## 最终方案

总体原则：

- Cody 只改系统提示词文案，不改 builder 结构和工具策略。
- QA JSON 路径在 unified runner 已注入时调用 `AskQuestionStreamUnified`，折叠 `conversation/delta/done/retrieval/graph/pipeline/error` 事件为兼容 `QAResponse`；runner 不可用时保留旧 RAG/Cypher 后备。
- assetcore 新增 `07-published-version-constraints`，为三张资产头表补 `published_version_id` 索引和 FK。PostgreSQL 执行完整 DDL；SQLite 测试环境只验证索引幂等和 SQL guard。
- 符号册新增 worker 配置项 `LEXICON_SYMBOL_FILE_LIMIT` 与 `LEXICON_SYMBOL_TERM_LIMIT`，默认 400/1200，总默认 1600；截断时写 artifact meta notice 并打 warning 日志。
- `pkg/events` 定义 `AssetPublishedPayload`，发布方构造 typed payload 后转为兼容 map；保留平台事件 JSON 字段名。
- memory 导入函数接受平台 owner ID；legacy `global`/空 user key 必须归属平台账户。新增 `bootstrap.CleanupLegacyGlobalMemoryOwner`，按旧伪 owner UUID 幂等更新到平台账户。
- 第 7 项只写 `/tmp/polish-d-report.md` 评估意见。

## 实施切片

1. 完成全局勘察并更新现状文档。
2. 逐项修改 1、2、3、4、5、6。
3. 编写第 3 和第 6 项幂等单测。
4. 执行 `go build ./...` 与受影响包 `go test`。
5. 生成 `/tmp/polish-d-report.md` 与闭环文档。

## 兼容性

需要保持 API 行为、JSONB 字段格式、默认配置值和历史迁移幂等。`QAResponse` 可追加 `conversation_id,omitempty`，不移除旧字段。

## 回滚方案

若某一项变更导致构建或测试失败，可按文件粒度回退该项最小改动；数据库迁移新增约束/索引本身需保持可重复运行，生产回滚应以反向迁移或人工 DDL 评审为准。

## 验证方案

- `go build ./...`
- 受影响包 `go test`
- 幂等单测覆盖第 3 和第 6 项迁移 SQL/迁移逻辑。
