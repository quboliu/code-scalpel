# 交付总结与闭环

## 文档信息

- Task ID: 202605210242-fix-advisor-stale-conversation
- 日期: 2026-05-21
- 任务分级: A 级（Bug 修复）

## 一、变更说明

### 改了什么

修复「AI 助手」（advisor 顾问）报 `conversation not found`、功能完全不可用
的 bug。

1. **后端 `AdvisorEngine.Chat()`**：带了 `conversation_id` 但数据库查不到对应
   对话时，不再返回错误（HTTP 500），改为**降级新建一个对话**——用户发消息
   永不因旧对话记录丢失而失败。查询条件仍带 `user_id`，降级只为当前用户
   新建属于自己的对话，不构成越权。
2. **前端 `useAdvisorStore.loadConversation`**：收到 404（对话不存在）时，
   清掉持久化在 localStorage 的失效 `conversationId`，退回「新对话」状态，
   不再静默保留导致用户被永久卡住。

### 根因（一手证据）

- 前端用 zustand persist 把 `conversationId` 持久化到浏览器 localStorage。
- 数据库在 2026-05-20 05:42 被全新初始化过（users/skills/projects 数据的最早
  时间戳均为该时刻），用户先前的 advisor 对话数据在此丢失，`advisor_conversations`
  表归零。
- 用户浏览器仍持有失效的 `conversationId`，发消息时后端查不到→ 500 硬失败；
  前端 `loadConversation` 静默失败、不清理失效 ID → 永久卡死。

> 关于「是否 skills 改造改坏」的核查：本次三个 skills 任务的提交
> （`334f61f` / `5c62904` / `dcd0760`）未改动任何 advisor 文件；advisor 代码
> 最后一次改动是 `67c43b8`（advisor 功能引入提交）。数据库初始化时间
> （05-20 05:42）早于最早的 skills 任务（`202605202302`，05-20 23:02）17 小时。
> 故障是「历史数据丢失 + advisor 代码自带的不容错设计」叠加所致，与 skills
> 改造无关。该不容错设计自 advisor 引入（`67c43b8`）即存在，本次予以根治。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `pkg/agent/advisor.go` | `Chat()`：失效 `conversation_id` 降级为新建对话，不再硬失败 |
| `web/app/src/stores/useAdvisorStore.ts` | `loadConversation`：404 时清理失效 `conversationId`；引入 `ApiError` |

### 配置/接口/数据变更

- 无接口签名、数据库结构、配置变更。
- `POST /advisor/chat` 行为修正：带失效 `conversation_id` 由「500」变为
  「成功 + 返回新 `conversation_id`」；正常路径不变。

### 回滚预案

- 纯代码改动、无数据变更，`git revert` 本次提交即可完整回滚。

### 已知限制

- 用户先前丢失的 advisor 历史对话**不可恢复**（数据已不存在），本次只能
  保证此后可正常开新对话。
- 数据库为何在 05-20 05:42 被初始化，本次未追查（早于经手范围、历史数据
  已不可恢复，非本次修复目标）。

## 二、闭环验收

### 需求是否完成

已完成。用户报告的 `conversation not found` 错误已修复并通过症状级验证。

### 验收项逐条核对

| # | 验收标准 | 状态 | 证据 |
| --- | --- | --- | --- |
| 1 | 带失效 conversation_id 发消息成功、返回新 ID | ✅ | `verify_advisor.py`：用真实失效 ID 复现，got 202 + 新 ID |
| 2 | 带有效 conversation_id 仍续用原对话 | ✅ | 验证：conversation_id 不变 |
| 3 | 前端 loadConversation 404 时清理失效 ID | ✅ 已部署 | 代码已实现，frontend 镜像已部署（客户端行为，建议用户确认） |
| 4 | 后端 `go build`/`go vet`、前端 `tsc`/`next build` 通过 | ✅ | 见 04 文档第一节 |
| 5 | 症状级验证：复现用户场景确认恢复可用 | ✅ | 见 04 文档第三节 |

### 验证证据

- 后端 `go build` / `go vet`：通过。
- 前端 `tsc`、Docker `next build`：通过。
- **症状级验证**：用 server 日志中用户实际卡住的失效 ID
  `7a83f9dc-...` 复现，`POST /advisor/chat` 由 500 变为 202、降级新建，
  `conversation not found` 错误消除；正常路径回归通过。
- 冒烟：`/assistant`、`/ready` 均 200。

详见 `04-verification.md`。

### 遗留问题

- 前端「loadConversation 404 清理失效 ID」属客户端逻辑，已随镜像部署；
  建议用户在自己卡住的浏览器上实际打开一次 AI 助手确认。

### 上线建议 / 是否可发布

- 已通过症状级验证，**可发布**，且 server / frontend 已部署。
- 用户即使不清浏览器缓存，也可直接在 AI 助手发消息（后端降级新建已兜底）。

### 后续待办

- 建议用户在原先卡住的浏览器上验证 AI 助手已恢复。
- 历史 advisor 对话数据无法恢复，用户需重新开始对话。
