# 验证记录

## 自动化测试

- `go test ./pkg/api/graph -run 'KnowledgeGraph|CardsUaKnowledge'`：通过。覆盖 KnowledgeGraph 读模型、语义资产合并后重新生成 tour、layer 分组 tour、dangling/空图场景。
- `cd web/app && npm test -- ua-cards-knowledge-native-adapter.test.ts ua-cards-learn-panel-parity.test.tsx ua-cards-tour-highlight.test.tsx ua-cards-diff-summary-panel.test.tsx ua-cards-knowledge-source-api.test.ts`：通过，5 个测试文件 21 个测试通过。
- `cd web/app && npm run build`：通过。构建仍输出仓库既有 React hook / a11y lint warning，本切片没有新增阻断错误。

## 部署验证

- 首次 `docker compose -f deployments/docker-compose.yml up -d --build server frontend` 因 Docker Hub `golang:1.25.11-alpine` metadata 请求超时失败，未替换服务。
- 重试后 Compose 构建成功，server 与 frontend 已部署到 3000。
- 最终 `docker compose -f deployments/docker-compose.yml ps server frontend` 显示：
  - `codescalpel-server`：`Up (healthy)`，端口 `8080`。
  - `codescalpel-frontend`：`Up`，端口 `3000`。

## API 验证

请求 live API：`/api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/knowledge`。

结果：

- HTTP 200。
- `nodes=2148`。
- `edges=4593`。
- `layers=1`。
- `tour=12`。
- 第一导览步骤：`Start with dto.go`，含 5 个 Knowledge 节点，首节点为 `file:github.com/quboliu/code-scalpel/backend/pkg/api/doccreation/dto.go`。

## 浏览器症状级验证

使用 `frontend-verify` Puppeteer 脚本访问：

`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`

操作路径：

1. 设置 Cards 中文 locale 并关闭 onboarding。
2. 进入 Knowledge 模式。
3. 切到 Learn persona。
4. 启动导览。

最终观测：

- LearnPanel 未启动前显示 12 个 Knowledge tour 步骤，每步显示“5 节点”等 metric。
- 启动后 active step 显示 `Start with dto.go` 和 `5 节点`。
- 画布选中 Knowledge 节点 `file:github.com/quboliu/code-scalpel/backend/pkg/api/doccreation/dto.go`。
- 当前节点邻居高亮数量为 74。
- 右侧 `CardsKnowledgeInfoPanel` 与 `CardsLearnPanel` 并存，导览没有被详情面板顶掉。
- Console error 为 0。

## 结论

本切片验证通过。Knowledge 模式已消费后端原生 tour，导览可以驱动 Knowledge 节点选中和邻居高亮，且 3000 已部署最新构建。
