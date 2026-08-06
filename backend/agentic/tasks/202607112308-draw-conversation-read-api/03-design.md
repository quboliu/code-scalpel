# 03 方案设计（P 级附加项含内）

## 最终方案
逐行参照 Cody 模板，在 `pkg/api/drawchat/` 新增 `conversations_handler.go`：

1. **Store 变体**（`pkg/agent/conversation_store.go`）：新增 `ListConversationsBySurfaceEntity(ctx, userID, surface string, entityID *uuid.UUID, limit int)`——在 BySurface 查询上加可选 `entity_id = ?`；不改既有函数签名（Cody 零影响）。
2. **三端点**（挂 drawchat 现有 auth 路由组，`router.go` drawchat 注册点追加）：
   - `GET /draw-agent/conversations`：query `diagram_set_id`（可选，非法 UUID 报 400）、`limit`（默认 20，上限 100）；响应 `{conversations:[{id,title,entity_id,last_message_at,created_at}]}`。
   - `GET /draw-agent/conversations/:id`：`GetOwnedConversation`（非 owner/不存在均 404）+ `LoadMessageRows`；响应 `{conversation:{...头}, messages:[{id,parent_id,role,content,is_sidechain,agent_id,created_at}]}`，content 原样透传 jsonb 块（投影由前端做，后端不预折叠——保持 Cody 同构）。
   - `DELETE /draw-agent/conversations/:id`：`DeleteOwnedConversation`，204。
3. **单测**：store 变体（entity 过滤命中/不过滤/空结果）+ handler 三端点（200/400/404/204、非 owner 404）——测试样式参照 cody handler 既有测试。

## P 级附加
- **风险评估**：纯新增只读+删除端点，不触写路径/不改 schema；最大风险=列表端点无 entity 过滤时全量拉取——limit 上限 100 兜底。
- **回滚**：git revert 即可，无数据迁移。
- **灰度**：端点上线后前端未接入前无人调用，天然灰度；第二波前端接入即放量。
- **监控**：沿用既有 gin 访问日志与 metrics 中间件；观察 404 率（owner 语义误用）与列表 QPS。

## 实施方式
codex 于 worktree `feat/draw-conversation-read-api` 实施（不 commit），Claude review 后合入主工作树提交。
