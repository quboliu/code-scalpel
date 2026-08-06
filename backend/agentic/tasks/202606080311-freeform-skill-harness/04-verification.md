# 04 验证记录

## 静态检查

### `git diff --check`

结果：通过，无空白错误。

### 旧路径引用搜索

命令：

```bash
rg -n "FilteredToolExecutor|NewFilteredToolExecutor|executeFreeFormFiltered|executeFreeFormWithExecutor|executeToolStepWithExecutor|executeParallelToolsWithExecutor" . -g '*.go'
```

结果：无匹配。`rg` 返回 exit 1，表示这些旧 filtered executor / old freeform path 名称在 Go 代码里已经没有引用。

## 自动化测试

命令：

```bash
go test ./pkg/agent ./pkg/api/doccreation
```

结果：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/agent	1.752s
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	0.074s
```

覆盖重点：

- `prepareFreeformSkillOptions` 会注入 `skill_mode` / `skill_slug` / `skill_prompt`。
- `allowed_tools` 会转换成 `skill_allowed_tools` 供统一 loop 消费。
- `["*"]`、空数组、非法 JSON 均不会收窄工具集。
- 调用方已传入的 `skill_allowed_tools` 不会被覆盖。
- `RunSkillGlobal` 仍能创建无 project 绑定的 Skill session。

## 容器部署验证

命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

结果：成功。后端镜像 `code-scalpel-server:latest` 已用当前工作区代码重建，`codescalpel-server` 已重启。由于 compose 依赖关系，`decompiler` 镜像也被顺带检查/重建并重启；PostgreSQL、Neo4j、MinIO、Redis 等数据服务保持运行。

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

浏览器侧可继续访问现有前端：

```text
http://localhost:3000
```

该前端会连接已重启的 API：

```text
http://localhost:8080
```

## 未执行项

未做人工浏览器流程验收。原因：本次改动为后端执行路径收敛，自动化测试与 API 健康检查已覆盖基础闭环；浏览器侧可由用户在现有前端触发 Doc Workbench / Skill run 做交互验收。
