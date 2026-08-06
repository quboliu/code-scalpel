# 04 部署与验证

## 文档信息

- Task ID: 202606040407-drop-advisor-conversations-table
- 日期: 2026-06-04
- 部署环境: 本机 live stack（后端 localhost:8080 / 前端 192.168.67.3:3000）

## 1. 构建 / 静态检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 包编译 | `go build ./pkg/agent/... ./internal/bootstrap/... ./cmd/server/...` | 通过 |
| gofmt | `gofmt -l <5 个改动文件>` | 无输出（无需格式化） |
| go vet | `go vet ./pkg/agent/ ./internal/bootstrap/ ./cmd/server/` | 通过 |
| Docker server build | `docker compose build server` | 通过 |

## 2. 单元测试

| 模块 | 命令 | 结果 |
| --- | --- | --- |
| 新增 advisor 头 seam 测试 | `go test ./pkg/agent -run TestAdvisorHead -count=1` | 通过 |
| 新增 bootstrap 守卫测试 | `go test ./internal/bootstrap -run 'TestBackfills_SkipWhenLegacyTableAbsent\|TestDropAdvisorConversationsTable'` | 通过 |
| pkg/agent 全包回归 | `go test ./pkg/agent -count=1` | 通过 |
| internal/bootstrap 全包回归 | `go test ./internal/bootstrap -count=1` | 通过 |

新增测试覆盖的 seam：
- `TestAdvisorHead_NoLegacyTable_ListGetDelete`：无 advisor_conversations 表时，List/Get/Delete 纯走统一 store，含 owner 隔离 404。
- `TestAdvisorHead_NilStore_DegradesGracefully`：无统一 store 时 List 空、Get/Delete not found，不 panic、不查任何旧表。
- `TestBackfills_SkipWhenLegacyTableAbsent`：旧表缺失时两个 backfill 经 HasTable 守卫 no-op。
- `TestDropAdvisorConversationsTable_Idempotent`：drop 幂等（IF EXISTS）。

## 3. Live 部署与 DB 验证（真实数据，非模拟）

drop 前：`advisor_conversations` 存在，12 行。部署后：

| 验证项 | 证据 | 结果 |
| --- | --- | --- |
| 表被 drop | `to_regclass('public.advisor_conversations')` → NULL | ✅ |
| drop 日志 | `DropAdvisorConversationsTable: ... dropped`；`DROP TABLE IF EXISTS advisor_conversations [rows:0]` | ✅ |
| 统一 store 完好 | `conversations WHERE surface='cody'` = 12 | ✅ |
| 第二次重启：backfill 守卫 | `BackfillAdvisorToUnified/CodyConversationTitles: legacy advisor_conversations absent — skipping` | ✅ |
| 第二次重启：表不重建 | AutoMigrate 后 `to_regclass` 仍 NULL（`<不存在>`） | ✅ |
| server 两次重启均 healthy | `docker inspect Health.Status=healthy` | ✅ |

## 4. 真实 endpoint 症状级验证（admin@codescalpel.local 登录态）

| 场景 | 请求 | 结果 |
| --- | --- | --- |
| 会话列表 | `GET /api/v1/advisor/conversations` | 返回 12 条，DTO 字段（id/title/last_message_at/created_at）完整，格式不变 |
| 会话详情 | `GET /advisor/conversations/{id}` | 头 + 2 条历史消息（来自统一 store） |
| 404 语义 | `GET /advisor/conversations/{随机 id}` | http 404 |
| 新建会话 | `POST /advisor/chat`（不带 conversation_id） | 返回 session_id + 新 conversation_id `52bacdec...`；统一 store 直查到新头（title + surface=cody），即 `uuid.New()` 铸 ID 链路脱离旧表成功 |
| 新会话入列表 | 再次 List | count 12→13，新 id 在列表中 |
| 删除会话 | `DELETE /advisor/conversations/{新 id}` | http 200；统一 store 该行归 0；后续 GET 返回 404 |

测试新增的 1 条会话已删除，恢复原始 12 条，无数据污染残留。

## 5. 结论

构建、静态检查、单测、live DB、真实 endpoint 全部通过。会话头读写删与新建链路完全脱离 `advisor_conversations`，旧表已 drop，重启幂等且不重建。功能对等，零回归。
