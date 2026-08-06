# 02 现状分析

## 存储与 Store 层（全部现成）
- 表：`conversations`（`internal/models/conversation.go:19-45`，scope 三轴 surface/entity_id/user_id + Title/LeafID/LastMessageAt）+ `conversation_messages`（:58-86，ParentID 树、Content jsonb=[]agent.ContentBlock、FK CASCADE）。
- Store：`pkg/agent/conversation_store.go` —— `ListConversationsBySurface`（:132-140，**无 entity 过滤**，需加变体）、`GetOwnedConversation`/`DeleteOwnedConversation`（owner 404 语义 :113-126）、`LoadMessageRows`（:220 起，已为「surface 各自投影展示」预留）。
- 写入侧：draw 每轮已 AppendMessage（`engine.go:902-952`），conversation_id 由前端传入（`drawchat/dto.go:26-29`）。

## HTTP 端点现状
- draw 面：仅 `POST /draw-agent/chat`（`pkg/api/drawchat/handler.go:29-32`）；注释自认需要 replay/resume 时升级（:14-19）。
- 模板：Cody 三端点 `GET/GET:id/DELETE /cody/conversations`（`pkg/api/cody/handler.go:28-41`）——鉴权、owner 语义、响应形状逐行可抄。
- 路由注册：`pkg/api/router.go`（drawchat 注册点附近，Bearer auth 组）。

## 风险点
- 公共接口变更（P 级）；读端点纯增量，不动写路径。
- `ListConversationsBySurface` 现有调用方为 Cody——加变体不改签名，零影响。
