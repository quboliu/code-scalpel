# 05 交付总结与闭环

## 文档信息

- Task ID: 202606040407-drop-advisor-conversations-table
- 需求标题: 退役旧 `advisor_conversations` 头表（ADR 0016 strangler 迁移最后收口）
- 任务级别: P（数据库结构变更 — DROP TABLE）
- 日期: 2026-06-04
- 负责人: Claude Code

## 交付状态

**已闭环。**

## 第一部分：变更说明

### 1. 改了什么

退役 ADR 0016 strangler 迁移的最后一项旧表 `advisor_conversations`（会话头）。会话头的创建/读取/列表/删除完全收口到统一 `conversations` 存储（surface=cody），旧表 dual-write / fallback 读 / dual-delete 全部撤掉，旧表 DROP。

### 2. 为什么这么改

triage（`202606040148-composer-bug-triage`）将本项列为 strangler 迁移**唯一剩余收口项**（主动推迟，非遗漏）。统一 store 已是头读源，旧表仅作回滚安全网；真实 DB coverage 校验 0 缺口后，按已落地的 `advisor_messages` drop 模式收掉最后一步。

### 3. 改动文件清单

| 文件 | 改动 |
| --- | --- |
| `pkg/agent/advisor.go` | Chat：存在性检查切 `store.GetOwnedConversation`、新会话 convID 改 `uuid.New()`（旧表此前是 ID 生成器）、删 dual-write Update；ListConversations/GetConversation 删旧表 fallback；DeleteConversation 删 dual-delete；移除不再使用的 `time` import |
| `internal/bootstrap/backfill_advisor_to_unified.go` | 新增 `DropAdvisorConversationsTable`（幂等 IF EXISTS）；`BackfillAdvisorToUnified` / `BackfillCodyConversationTitles` 加 `HasTable` 守卫（旧表无条件查询，drop 后须守卫否则启动报错） |
| `cmd/server/main.go` | AutoMigrate 移除 `&models.AdvisorConversation{}`（保留 struct 作 DTO）；DropAdvisorMessagesTable 后新增 DropAdvisorConversationsTable 调用 |
| `pkg/agent/advisor_head_drop_test.go` | 新增 seam 测试（无旧表头路径 + nil store 降级） |
| `internal/bootstrap/drop_advisor_conversations_test.go` | 新增守卫/幂等测试 |
| `agentic/tasks/202606040407-.../*` | 5 份文档 + commands |

### 4. 配置 / 接口 / 数据变更

- 配置：无。
- 接口：无 schema 变更，advisor API 响应 DTO 字节兼容（`codyHeadToAdvisor` 投影不变），前端 0 改动。
- 数据：DROP TABLE advisor_conversations（12 行，已 100% 覆盖进统一 store）。统一 store schema 不变。

## 第二部分：高风险（P 级）附加要求

### 5. 风险评估

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| DROP 后头只存旧表 → 丢会话 | 高 | 真实 DB coverage 校验：12↔12，0 丢失风险 / 0 覆盖缺口 / 0 标题缺口（见 02） |
| 新会话 convID 此前靠旧表 gorm 默认生成 | 中 | 改 `uuid.New()` + UpsertConversationHead 建头；真实 endpoint 新建链路验证通过 |
| 两 backfill 无条件查旧表，drop 后启动报错 | 中 | 加 HasTable 守卫；第二次重启确认「absent — skipping」无报错 |
| 列表排序键 last_message_at 丢失 | 低 | 统一头由 UpsertConversationHead + AppendMessage 双重维护，比旧表更新鲜 |

### 6. 回滚方案

- 代码回滚：`git revert` 本 commit。AutoMigrate 会重新空建 `advisor_conversations` 表；统一 store 仍是唯一头真源，功能不受损（旧表空表无害）。
- 数据不可逆：DROP 已删旧表 12 行，但这些头在统一 store 有完整副本，回滚后读路径照常。无需恢复旧表数据。

### 7. 灰度 / 分批建议

- 本机单实例部署，无多副本；drop 由 server 启动 bootstrap 幂等执行，天然单点一次完成。
- 已分两次重启验证幂等：首次执行 drop，二次走守卫 no-op。

### 8. 监控观察点

- server 启动日志：`DropAdvisorConversationsTable` / `... absent — skipping`，不应出现 advisor_conversations 查询报错。
- advisor 会话列表/详情接口错误率与空列表率。
- 用户反馈：Cody 历史会话是否仍可见、新建/删除是否正常。

## 第三部分：闭环验收

### 9. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 表被 drop | 是 | `to_regclass` → NULL；DROP 日志 |
| AC-2 新建会话成功，统一头创建 | 是 | `POST /advisor/chat` 返回新 convID，统一 store 直查到头 |
| AC-3 列表/详情/删除行为不变 | 是 | 真实登录态 List 12、详情头+历史、DELETE 200+404 |
| AC-4 两次重启 healthy 无报错不重建 | 是 | 二次重启守卫 skip，AutoMigrate 不重建，healthy |
| AC-5 seam 测试覆盖无旧表头路径 | 是 | 4 个新增测试通过，全包回归通过 |

### 10. 遗留问题

无。本项为 strangler 迁移最后收口，完成后 advisor 侧旧 bespoke 表（messages + conversations）均已退役，会话存储完全统一。

### 11. 最终结论

ADR 0016 会话存储统一迁移**全部收口完成**。本任务已闭环：代码改动最小、功能对等、真实 DB 与真实 endpoint 双重症状级验证通过、重启幂等。
