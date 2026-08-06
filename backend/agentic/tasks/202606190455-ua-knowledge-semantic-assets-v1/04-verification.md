# 04 验证

## 自动化测试

```bash
go test ./pkg/api/graph
```

结果：通过。

覆盖点：

- Lexicon concept 合并为 UA `topic`。
- Lexicon evidence 只连向已存在代码节点。
- Graph Insights summary 合并为 UA `source`。
- Graph Insights claim 使用 `cites` 指向 source。
- 语义资产合并后过滤 dangling edge，并刷新 layer node ids。

## 部署验证

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

结果：成功，`codescalpel-server` 状态为 healthy，3000 前端继续运行。

## API 验证

请求：

```text
GET /api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/knowledge
```

结果：

- `kind=knowledge`
- `nodes=2146`
- `edges=4592`
- `lexiconNodes=120`
- `lexiconEvidenceEdges=150`
- `claimNodes=25`
- `sourceNodes=1`
- `citesEdges=25`
- `warning=null`

## 前端症状级验证

使用 `frontend-verify` 的 puppeteer harness 打真实地址：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

验证结果：

- Knowledge 模式按钮变为 active。
- `cards-knowledge-canvas` 存在。
- DOM 渲染 `2146` 个 ReactFlow node。
- DOM 渲染 `4592` 条 ReactFlow edge。
- 页面 warning 为空。
- `No knowledge graph nodes` 未出现。
- console error 为 `0`。

## 发现的问题与处理

- 第一次 puppeteer 验证把 `CS_API_URL` 设置为 `http://localhost:8080`，harness 拼接 `/auth/login` 后得到 404；改为 `http://localhost:8080/api/v1` 后解决。
- 第二次普通 `page.click` 没有切换到 Knowledge 模式；改为 DOM click event 并等待 active class 后，成功验证 Knowledge canvas。
- live Lexicon 数据实际在最新 failed run 上；producer 已采用 succeeded 优先、空结果回退最新已落库 term 的策略，避免语义资产被误丢。
