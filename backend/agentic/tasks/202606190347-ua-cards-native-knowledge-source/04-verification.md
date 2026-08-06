# 04 验证记录

## 构建与测试

| 项目 | 结果 | 说明 |
| --- | --- | --- |
| 前端目标 Vitest | 通过 | 4 个测试文件，17 个测试通过 |
| TypeScript | 通过 | `npx tsc --noEmit` |
| 前端 lint | 通过 | 仅仓库既有 warning |
| 后端目标测试 | 通过 | `go test ./pkg/api/graph -run 'TestGetCardsUaKnowledgeGraph|TestRebuildProjectLayoutRequiresOwner'` |
| 后端 graph package 测试 | 通过 | `go test ./pkg/api/graph` |
| diff 检查 | 通过 | `git diff --check` |

## 部署验证

- 前端已通过 `scripts/deploy-frontend-cached.sh` 部署到 3000。
- 后端已通过 `docker compose -f deployments/docker-compose.yml up -d --build server` 重建并重启 server。
- `GET /api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/knowledge` 返回 204，body 为空。
- 真实浏览器验证 Cards Knowledge 视图:
  - canvas: true
  - ReactFlow: true
  - nodes: 1984
  - edges: 4733
  - warning: false
  - knowledgeRequests: 1
  - console errors: 0
  - 截图: `/tmp/ua-cards-native-knowledge-source.png`

## 验证中的问题与处理

- 第一次浏览器验证因前端探测不存在的 future endpoint 产生两个 404 console error。已通过新增后端 204 占位端点从根上修复。
- server 重启后首次 map/geojson 请求曾出现一次 500；随后直接 API 验证 map/geojson 以 200 返回，耗时约 7.15 秒，并且最终浏览器验证通过。
