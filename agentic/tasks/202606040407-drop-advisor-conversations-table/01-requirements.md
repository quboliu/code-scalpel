# 01 需求分析

## 文档信息

- Task ID: 202606040407-drop-advisor-conversations-table
- 需求标题: 退役旧 `advisor_conversations` 头表，完成 ADR 0016 strangler 迁移最后收口
- 任务级别: P（数据库结构变更 — DROP TABLE）
- 日期: 2026-06-04
- 负责人: Claude Code

## 背景

ADR 0016「统一 Harness / 会话存储」采用 strangler 模式渐进收口：会话**消息**与**头行**逐步从旧的 bespoke `advisor_*` 表迁移到统一 `conversations + messages` 存储。

- Step 5（commit 4bfa460a）已 drop 旧 `advisor_messages` 表，消息全量走统一 store。
- Step 7（commit 700113c1）已把会话**头**收口到统一 store：`ListConversations` / `GetConversation` / `DeleteConversation` 的读源都切到统一 store，旧 `advisor_conversations` 仅保留 **dual-write + fallback 读** 作为回滚安全网。

triage 文档 `202606040148-composer-bug-triage/05-delivery.md` 明确把「清理 `advisor_conversations` 头表 dual-write/fallback」列为 **strangler 迁移唯一剩余收口项**（标 P2，按设计主动推迟，非遗漏）。本任务即收口这一项。

## 目标

1. Drop 旧 `advisor_conversations` 表，撤掉所有 dual-write、fallback 读、dual-delete。
2. 新会话头的创建/读取/删除完全走统一 store（surface=cody）。
3. 保留 `AdvisorConversation` Go struct 作为 advisor API 返回 DTO（与 advisor_messages drop 同模式，保持响应 JSON 字节兼容）。
4. drop 后两个历史 backfill（`BackfillAdvisorToUnified` / `BackfillCodyConversationTitles`）不得因表消失而启动报错。

## 非目标

- 不改 advisor API 的对外响应结构（前端 0 改动）。
- 不动统一 store 的 schema。
- 不处理 Draw / QA 等其它 surface（它们不依赖 advisor_conversations）。

## 用户故事

作为平台用户，我在 Cody 里新建/查看/删除会话，行为与现在完全一致；底层旧表退役对我不可见。

## 输入输出

- 输入：现有 12 条 advisor_conversations 头、对应 12 条 conversations(surface=cody) 统一头。
- 输出：advisor_conversations 表被 drop；advisor.go 不再触碰旧表；统一 store 为唯一头存储。

## 影响范围

- `pkg/agent/advisor.go`（Chat / ListConversations / GetConversation / DeleteConversation）
- `cmd/server/main.go`（AutoMigrate 移除 + 新增 drop 调用）
- `internal/bootstrap/backfill_advisor_to_unified.go`（新增 drop 函数 + 两 backfill 加 HasTable 守卫）
- 新增 advisor 头路径 seam 测试

## 约束

- 遵循已落地的 advisor_messages drop 模式（幂等 `DROP TABLE IF EXISTS`、struct 保留作 DTO、drop 在 backfill 之后）。
- 不丢功能、对等才 cutover（memory: 大改动不许丢功能）。
- 验证用真实 DB（memory: 验证必须用真实数据非模拟）。

## 风险

- DROP TABLE 不可逆：若有头只存在于旧表会丢会话 → 已用真实 DB coverage 校验为 0 缺口（见 02）。
- 新会话 convID 此前由旧表 gorm 默认生成，drop 后需改 `uuid.New()`，若漏改会崩。
- 两个 backfill 无条件查旧表，drop 后会报错 → 必须加 HasTable 守卫。

## 验收

- AC-1：advisor_conversations 表被 drop（live DB `\dt` 不再有该表）。
- AC-2：Cody 新建会话成功，convID 非空，统一头被创建。
- AC-3：会话列表 / 详情 / 删除行为不变（真实登录态 live 验证）。
- AC-4：server 重启两次均 healthy，无 backfill 报错、无 AutoMigrate 重建该表。
- AC-5：新增 seam 测试覆盖「无 advisor_conversations 表时头路径仍正常」，go test 通过。
