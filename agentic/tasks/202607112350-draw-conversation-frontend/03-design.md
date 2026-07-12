# 03 方案设计（02 现状并入本文首节）

## 现状要点
- `AiPanel.tsx`：convId/messages 裸 useState；`useEffect([node?.id])` 切文件即 abort + 换新 UUID + 清消息（丢失根因）；后端记忆按 conversation_id 服务端加载（前端不带历史）。
- 后端三端点已上线（`/draw-agent/conversations*`），BFF `[...path]` 代理天然透传 GET/DELETE。

## 设计
1. 新模块 `src/lib/studio/drawConversations.ts`：list/get/delete 客户端 + `projectConversationMessages` 投影（规则见 01 目标 2；防御 content 非数组脏行）。
2. `AiPanel.tsx`：
   - 模块级 `lastConvByNode: Map<nodeId, convId>`（SPA 缓存；服务端真源）。
   - 切文件 effect：保留 abort/清空/解锁（D-1/D-6 原语义），追加异步恢复——list(diagram_set_id) → 缓存命中且在列表则用之；缓存指向服务端无头行的会话（/clear 后未发言）视为刻意空白会话不回退；否则取最近会话 → get 回放 → 投影 setMessages。守卫：alive + nodeIdRef + abortRef（用户抢先发送则放弃恢复）。
   - 发送时 `lastConvByNode.set(nodeId, convId)`；/clear 与「新会话」置缓存为新 UUID（归档语义）。
   - 头部会话切换器：History 按钮 + 下拉（新会话/列表/删除），data-testid 齐全供 ST 驱动。
3. 回放绝不触发 onStreamSource/onApplyEdit——只 setMessages。

## 回滚
git revert 单 commit；后端端点独立无依赖。

## 验证方案
check → 部署 → N-1（API）+ N-2/3/4（UI 串联，单次 LLM 生成控制成本）→ D 组回归 → smoke。
