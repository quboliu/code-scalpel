# 04-verification.md

## 验证范围

本阶段验证从 Workbench Doc 草稿保存 private 文档模板、规则化脱敏、前端入口和模板复用闭环。由于新增公共 API，按 P 级记录风险、回滚、灰度和监控观察点。

## 静态与单元验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化与 doccreation 单测 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 通过。新增测试覆盖从 draft 创建 private template、默认版本、脱敏清理、模板列表可见。 |
| 前端类型检查 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 通过。 |
| Template smoke 语法检查 | `node --check scripts/workbench-doc-template-smoke.mjs` | 通过。 |

## Docker 构建与健康检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| server/frontend 镜像构建与 smoke stack 启动 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` | 通过。 |
| API/前端健康检查 | `curl http://127.0.0.1:8280/health` / `curl http://127.0.0.1:3200` | API `200`，前端 `200`。 |

## 完整回归冒烟

| 验证项 | 结果 |
| --- | --- |
| Workbench Doc 基础 API | 通过，`pass=24 fail=0 total=24`。 |
| Workbench Doc 浏览器 | 通过。 |
| Space 发布 | 通过，`pass=21 fail=0 total=21`。 |
| Doc/Draw | 通过，`pass=14 fail=0 total=14`。 |
| Preset | 通过，`pass=12 fail=0 total=12`。 |
| 协作者权限 | 通过，`pass=11 fail=0 total=11`。 |
| Citation/export | 通过，`pass=12 fail=0 total=12`。 |
| 模板泛化 | 通过，`pass=11 fail=0 total=11`。 |

## 模板泛化专项结论

- `POST /doc-creation/drafts/:id/templates` 可创建 private template 和 v1 template version。
- 模板正文首个 H1 被泛化为 `# {{ title }}`。
- Sanitizer 清理 source project UUID、`workbench-doc-diagram` marker、citation footnote definition。
- 响应返回 `removed_markers`，smoke 中记录 4 类清理标记。
- 新模板出现在 `GET /doc-creation/templates` 列表中。
- 新模板版本可被 `POST /doc-creation/plans` 的 `document_template_version_id` 使用。

## P 级风险与回滚

- 风险：sanitizer 是规则化清理，不是完整 DLP；已在 UI 和文档中按 deterministic sanitize 定义边界。
- 权限：创建模板只允许草稿 owner，不允许 collaborator 导出 owner 文档。
- 回滚：回滚新增 API、service、DTO、前端入口和 smoke 即可；未新增表。已创建 private 模板属于用户数据，可保留或按 `category=workbench-doc` 审计清理。
- 灰度：建议先对内部用户开放“保存为模板”入口。
- 监控：观察模板创建接口 4xx/5xx、private template 增长量、使用私有模板创建 plan 的错误率。
