# 04 验证记录

## 自动化测试

命令：

```bash
go test ./pkg/agent ./pkg/api/doccreation
```

结果：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/agent	1.777s
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	(cached)
```

覆盖重点：

- `buildSkillRuntimeVars` 注入 `project_id` / `session_id`。
- `inputJSON` 中的 `goal` / `source_job_id` / `parent_artifact_id` 可进入 vars。
- 缺失 `output_language` 时默认为 `zh`。
- 缺失 `reference_document_ids` 时注入空字符串。
- `options` 中的 `diagram_set_id` / `diagram_set_version_id` 优先于 Skill 默认绑定。

## 静态检查

命令：

```bash
git diff --check
```

结果：通过，无空白错误。

## 差异复核

代码差异集中在：

- `pkg/agent/engine.go`
- `pkg/agent/skill_runtime.go`
- `pkg/agent/skill_runtime_test.go`

`executeCardStrategy` 的 runtime vars 内联构建已替换为：

```go
vars := buildSkillRuntimeVars(projectID, sessionID, deck, inputJSON, options)
```

step 执行、tool 调用、synthesis、profile card phase 逻辑未改。

## 容器部署验证

命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

结果：成功。后端镜像 `code-scalpel-server:latest` 已用当前工作区代码重建，`codescalpel-server` 已重启。由于 compose 依赖关系，`decompiler` 也被顺带 recreate；PostgreSQL、Neo4j、MinIO、Redis 等数据服务保持运行。

后续检查：

```bash
docker ps --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
curl -fsS http://localhost:8080/health
```

结果：

```text
codescalpel-server   code-scalpel-server:latest   Up ... (healthy)   0.0.0.0:8080->8080/tcp
{"service":"code-scalpel-api","status":"healthy"}
```

浏览器侧可继续访问：

```text
http://localhost:3000
```
