# 04 验证

## 自动化验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端 graph 包测试 | `go test ./pkg/api/graph` | 通过 |
| Cards UA 契约相关 Vitest | `npm test -- --run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-source-api.test.ts` | 通过，3 个文件 18 个测试 |
| 前端类型检查 | `npx tsc --noEmit` | 通过 |

第一次后端测试曾因新 helper `intFromAny` 与既有 `service.go` helper 同名但签名不同而失败。已改为 `knowledgeIntFromAny` / `knowledgeFloatFromAny` 后重跑通过。后续将 handler、DTO、builder 拆分为独立文件后，再次重跑上述三项验证，全部通过。

## 部署验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| server 重建部署 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 通过，`codescalpel-server` healthy |
| frontend 重建部署 | `scripts/deploy-frontend-cached.sh` | 通过，3000 frontend started；build 仅出现既有 lint warning |
| 容器状态 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 通过，server healthy，frontend up |
| 页面 HTTP | `curl http://127.0.0.1:3000/codesets/.../graph?view=cards` | 200 |

拆分后重新执行 `docker compose -f deployments/docker-compose.yml up -d --build server`，并确认 `codescalpel-server` healthy。

## API 症状级验证

使用本地登录态请求：

```text
GET http://127.0.0.1:8080/api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/knowledge
```

结果摘要：

```json
{
  "kind": "knowledge",
  "version": "1.0.0",
  "nodes": 1775,
  "edges": 4002,
  "layers": 1,
  "tour": 1,
  "firstNodeType": "entity",
  "firstEdgeType": "builds_on"
}
```

说明：端点已从 204 占位升级为真实 UA KnowledgeGraph JSON。

拆分并重新部署 server 后再次请求，结果仍为：

```json
{
  "kind": "knowledge",
  "nodes": 1775,
  "edges": 4002,
  "layers": 1,
  "tour": 1
}
```

## 浏览器症状级验证

使用 `frontend-verify` 真实打开 `http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`，注入登录态后点击 `知识` 视图。

最终验证结果：

```json
{
  "canvas": { "width": 1140, "height": 801 },
  "renderedNodes": 1775,
  "renderedEdges": 4002,
  "knowledgeButtonClass": "cards_modeToggleActive__tp5Wl",
  "warningCount": 0
}
```

`CONSOLE_ERRORS: 0`。

截图保存于 `/tmp/ua-knowledge-producer-v1-diagnose.png`，已人工查看：Cards 页面可渲染 Knowledge canvas。

拆分并重新部署 server 后再次跑浏览器指标：

```json
{
  "canvas": { "width": 1140, "height": 801 },
  "renderedNodes": 1775,
  "renderedEdges": 4002,
  "warningCount": 0
}
```

`CONSOLE_ERRORS: 0`。

## 已知非阻塞验证插曲

- 第一次 frontend verify 使用 `CS_API_URL=http://127.0.0.1:8080`，harness 实际会拼 `/auth/login`，因此返回 404。修正为 `http://127.0.0.1:8080/api/v1` 后继续验证。
- 第二次固定等待 `[data-testid="cards-knowledge-canvas"]` 的脚本超时；随后诊断脚本确认点击后 canvas 可出现，最终指标脚本重跑通过。
