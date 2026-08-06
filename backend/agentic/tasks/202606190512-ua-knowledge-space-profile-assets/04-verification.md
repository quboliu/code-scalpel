# 04 验证

## 自动化测试

```bash
go test ./pkg/api/graph
```

结果：通过。

覆盖点：

- Profile document 作为 UA `source` 合并。
- Profile source 通过 `cites` 指向 Graph Insights source。
- Lexicon、Insights、Document 三类语义资产可同时合并。
- 合并后过滤 dangling edge，并刷新 layer node ids。

## 部署验证

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

结果：成功，server 重新构建并启动，3000 frontend 保持运行。

## API 验证

请求：

```text
GET /api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/knowledge
```

结果：

- `nodes=2148`
- `edges=4593`
- `article=484`
- `source=2`
- `docNodes=2`
- `profileNodes=1`
- `spaceDocumentNodes=1`
- `docEdges=1`
- 文档路径：
  - `artifacts/01d1c0cd-15f4-478f-bf5f-0ec38aff3abb/readme/project-readme.md`
  - `artifacts/01d1c0cd-15f4-478f-bf5f-0ec38aff3abb/profile/project-profile.md`

## 前端症状级验证

真实地址：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

验证结果：

- Knowledge 模式 active。
- `cards-knowledge-canvas` 存在。
- DOM 渲染 `2148` 个 ReactFlow node。
- DOM 渲染 `4593` 条 ReactFlow edge。
- DOM 可见 `2` 个文档节点。
- 文档节点文本包含 `project-readme.md` 和 `Project Profile Card`。
- 页面 warning 为空。
- console error 为 `0`。

## 已知后续

native Knowledge node 目前没有专门详情面板，卡片只展示摘要。完整 `knowledgeMeta.excerpt/path/assetKind` 展示应作为下一轮前端切片处理。
