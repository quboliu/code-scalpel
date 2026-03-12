# 部署与验证

## 构建检查

- Go 编译 `go build ./...`：通过
- TypeScript 编译 `npx tsc --noEmit`：通过
- Docker server + frontend 镜像构建：成功

## 部署

- `docker compose up -d server frontend`：两个容器重新创建并启动成功

## API 验证

### Cypher 查询 API

请求：
```bash
POST /api/v1/projects/{id}/graph/query
{"cypher": "MATCH (p:Package) WHERE p.project_id = $projectId RETURN p.name LIMIT 5"}
```

响应：正确返回 5 个包名，columns/rows 格式正确。

### 写操作拦截

请求：
```bash
POST /api/v1/projects/{id}/graph/query
{"cypher": "CREATE (n:Test) RETURN n"}
```

响应：
```json
{"error": "write operation \"CREATE\" is not allowed; only read queries are permitted"}
```

### LLM 问答 API

请求：
```bash
POST /api/v1/projects/{id}/graph/qa
{"question": "这个项目有哪些包？列出前5个"}
```

响应：
- `answer`：自然语言回答（中文）
- `cypher`：生成的 Cypher 查询
- `columns` + `rows`：查询结果数据
- Cypher 语法正确、自动包含 `$projectId`、有 LIMIT

## 功能验证

| 验证项 | 结果 |
|--------|------|
| Cypher 查询正确返回结果 | 通过 |
| 写操作 Cypher 被拒绝 | 通过 |
| LLM 生成 Cypher 并执行 | 通过 |
| LLM 返回自然语言回答 | 通过 |
| Q&A 页面 HTTP 200 | 通过 |
| Go + TypeScript 编译无错误 | 通过 |
| Docker 镜像构建成功 | 通过 |
