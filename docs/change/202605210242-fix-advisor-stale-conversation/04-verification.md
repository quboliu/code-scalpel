# 部署与验证

## 文档信息

- Task ID: 202605210242-fix-advisor-stale-conversation
- 日期: 2026-05-21

## 一、构建/编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译 | `go build ./...` | ✅ 通过 |
| 后端静态检查 | `go vet ./pkg/agent/...` | ✅ 通过 |
| 前端类型检查 | `node_modules/.bin/tsc --noEmit` | ✅ advisor 相关文件无错 |
| 镜像构建 | `docker compose build server frontend` | ✅ 两镜像 Built（exit 0） |

## 二、部署步骤

```bash
docker compose -f deployments/docker-compose.yml build server frontend
docker compose -f deployments/docker-compose.yml up -d server frontend
```

部署后 server `/ready` 返回 200。

## 三、症状级验证（核心）

按 CLAUDE.md 调试纪律，验证项与需求症状一一对应。脚本
`/tmp/verify_advisor.py` **直接使用 server 日志中用户实际卡住的失效对话 ID
`7a83f9dc-bb53-4055-acd3-3ee8f2ee4624`** 复现用户场景，结果全部 PASS：

```text
[PASS] 带失效 conversation_id 发消息不再 500 (got 202)
[PASS] 返回了新的有效 conversation_id 且不等于失效 ID (got 883b4161-...)
[PASS] 不带 conversation_id 发消息成功 (got 202)
[PASS] 新建对话返回有效 conversation_id (got cdf81b9d-...)
[PASS] 带有效 conversation_id 发消息成功 (got 202)
[PASS] 续用同一对话（conversation_id 不变）
[PASS] GET 不存在的对话仍返回 404
  清理对话 cdf81b9d-... DELETE -> 200
  清理对话 883b4161-... DELETE -> 200
RESULT: PASS
```

逐项对应：

- **症状修复**：带用户那个失效 `conversation_id` 发消息——修复前返回
  HTTP 500 `conversation not found`，修复后返回 **202** 并降级为新对话、
  返回新的有效 `conversation_id`。「conversation not found」错误已消除。
- **正常路径回归**：不带 ID（新建）、带有效 ID（续用原对话）行为不变。
- **语义保持**：`GET /advisor/conversations/:id` 对不存在的对话仍返回 404。

## 四、核心场景冒烟

| 场景 | 验证 | 结果 |
| --- | --- | --- |
| `/assistant` AI 助手页面 | `curl` HTTP 状态 | ✅ 200 |
| 后端健康 | `/ready` | ✅ 200 |

## 五、验证范围说明

- 本次症状级验证覆盖的是用户报告的确切错误——`POST /advisor/chat` 因失效
  `conversation_id` 返回 `conversation not found`（HTTP 500）。该错误已消除。
- `POST /advisor/chat` 返回 202 表示 agent 会话已成功启动；其后的 LLM 流式
  回复经由 SSE，属另一链路，不在本 bug 范围内。
- 前端 `loadConversation` 收到 404 清理失效 ID 的行为属客户端逻辑，已随
  frontend 镜像部署。

## 六、待用户浏览器目测

1. **无需清 localStorage 即可恢复**：用户此前卡住的浏览器（localStorage 仍存
   失效 `conversationId`）直接打开 AI 助手发消息，应能正常发出（后端降级新建）。
2. 打开 AI 助手页面时，前端 `loadConversation` 对失效 ID 收到 404 后会清掉它，
   退回新对话状态。

## 七、验证结论

- 构建检查、**症状级复现验证**、冒烟：**全部通过**。
- 用户报告的 `conversation not found` 错误已修复，AI 助手恢复可用。
- 客户端行为（loadConversation 清理失效 ID）已部署，建议用户在自己卡住的
  浏览器上确认一次。
