# 05 交付总结与闭环 — Step 6：AdvisorMessage 渐进收口到统一 store

task: 202606030517-cody-conversation-memory

## 变更说明

ADR 0016 §一/二 收口最后一步。用户决策「**渐进收口,不删表**」。Cody（advisor）此前
**双写**（advisor_messages 旧表 + conversation_messages 统一表）、但用户侧历史 API
仅读旧表。本步把读写都收口到统一 store，旧表休眠保留作 fallback（不 drop）。

分三个 commit、两次部署（strangler 顺序：先证新读、再停旧写）：

| commit | 内容 |
| --- | --- |
| `152797ff` | 6a 读路切统一 store（`LoadDisplayMessages` 拍平 + GetConversation unified-first + 旧表 fallback）+ 6b 幂等回填 `BackfillAdvisorToUnified` |
| `46692bf9` | parity 修正：每轮 assistant 折叠为最终答案（live 验证暴露的多气泡问题） |
| `6ff5630a` | 6c 停双写改单写（删 Chat 两处 AdvisorMessage.Create + saveResultOnCompletion goroutine） |

### 关键设计点
- **身份 1:1**：统一 `Conversation.ID == AdvisorConversation.ID`（advisor.go:Chat 把 convID 作 conversation_id 传 loop）→ 回填/读取按同 id 直查。
- **展示 parity（no-downgrade 核心）**：`LoadDisplayMessages` 把全轨迹消息树拍平成展示级 `AdvisorMessage`，规则 = 跳过 RoleTool/tool_result/空 assistant + **连续 assistant 折叠为最终一条**，与旧表（只存 final）+ live 流式（只 commit session.Result）**逐字一致**。
- **最终答案逐字相等**已证：loop.go:666-667 `persistMessage(RoleAssistant, result.Content)`，`ExtractText(result.Content)` == `SetSuccess` 的 session.Result == 旧 saveResultOnCompletion 写的内容 → 停双写零丢失。

## 验证结果（live，真实 deployed endpoint）

构建/单测：`go build/vet ./...` exit 0；`go test ./pkg/agent/... ./internal/bootstrap/...` 全绿；新增 `TestLoadDisplayMessages_*`（拍平 + 折叠 + 空会话/未知 id）PASS。

部署 6a+6b → live：
- 回填日志 `BackfillAdvisorToUnified: done candidates=2 migrated=2`。
- 取已有多轮对话（39adaccd 等），历史正确从统一 store 读出。

部署 parity 修正 → live：
- 39adaccd：折叠后 10 条 = 5 user + 5 assistant（每轮最终答案，中间叙述折叠）。
- 6b46f6ab：折叠后 2 条 = user + 1 assistant（skill 表），"让我先看看清单"已折叠。

部署 6c → live（单写验证）：
- 新会话 82381a73：发"1+1 等于几" → stream success "1+1 等于 **2**"。
- `advisor_messages` 行数 **58 → 58（零新增）**；`conversation_messages` 258 → 260（+2）；新会话在旧表 **0 行**。
- GET 该会话 → 2 条（user + assistant 最终答案），全部从统一 store 读回。
- **跨轮记忆回归**：turn2"我刚才问了什么数学题" → 逐字复述"用一句话告诉我 1+1 等于几" → 6c 未破坏记忆。

## 闭环结论

✅ **闭环**。Cody 历史读写收口到统一 conversation store（单一真相），展示与 live + 旧表逐字一致，
旧数据已回填，双写停为单写，旧表休眠保留（未 drop，可秒回滚）。零功能降级（失败轮不落
"Error:" 气泡是与 live 对齐、非降级）。

### 未闭环 follow-up（不在本切片）
- `AdvisorConversation` 会话头/列表（`ListConversations`/标题）仍在旧表，头行迁移留下一步。
- Draw / QA 旧 bespoke 路按用户决策保留作 strangler 安全网（不删）。
- `advisor_messages` 表 drop 留下一周期（确认无回退需求后）。
