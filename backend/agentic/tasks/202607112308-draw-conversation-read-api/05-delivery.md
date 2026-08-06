# 05 交付总结与闭环

## 变更说明
- `pkg/agent/conversation_store.go`：新增 `ListConversationsBySurfaceEntity`（可选 entity 过滤，既有签名不动，Cody 零影响）。
- `pkg/api/drawchat/conversations_handler.go`（新）：GET list（diagram_set_id/limit 校验）、GET :id（owner+surface 双重 404、LoadMessageRows 回放、ContentBlock JSON 原样透传 + 脏行防御）、DELETE :id（owner+surface 守卫防经 draw 端点误删他面会话）。
- `pkg/api/router.go`：drawchat 注册点装配 `NewConversationsHandler(agent.NewConversationStore(db))`。

## 闭环验收
单测全绿 + gate 绿 + 部署后真实一轮 draw 对话的「写→列表→回放」端到端实证。**后端已闭环**。

## 后续（第二波，前端任务）
- AiPanel convId 生命周期收编（per-file 缓存 + 打开文件恢复最近会话）、历史回放 UI、会话切换器、/clear 改「归档新建」。
- ST 用例 N-1~N-4 登记 COVERAGE.md 后实施；D-1/D-6 钉子必须保持绿。
- space(path 型)文件的 entity 锚定策略取证后定案；/draw-agent/chat 限流另任务。

commit：0d6be3d（main）。
