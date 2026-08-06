# 04-verification.md

## 验证范围

本阶段验证 Workbench Doc 文档级协作权限的标准闭环：owner 管理协作者，viewer/commenter 只读，editor 可编辑，共享文档进入协作者草稿列表，移除协作者后访问失效。由于本阶段涉及权限边界，按 P 级任务记录风险、回滚、灰度与监控观察点。

## 静态与单元验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化与 doccreation 单测 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 首次失败，原因是测试内 `users` 临时表缺少 `deleted_at`，与 `models.User` 的 soft delete 查询不匹配。补齐测试 schema 后通过。 |
| 前端类型检查 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 通过。 |
| 协作者冒烟脚本语法检查 | `node --check scripts/workbench-doc-collab-smoke.mjs` | 通过。 |

## Docker 构建与健康检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| server/frontend 镜像构建与 smoke stack 启动 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` | 通过。 |
| API/前端健康检查 | `curl http://127.0.0.1:8280/health` / `curl http://127.0.0.1:3200` | API `200`，前端 `200`。 |

## 回归冒烟

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Workbench Doc 基础 API 冒烟 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh` | 通过，`pass=24 fail=0 total=24`。 |
| Workbench Doc 浏览器冒烟 | `WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs` | 通过，manual-first、版本快照、版本对比均可用。 |
| 发布到 Space 冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | 通过，`pass=21 fail=0 total=21`。 |
| Doc/Draw 集成冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs` | 通过，`pass=14 fail=0 total=14`。 |
| Preset 冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs` | 通过，`pass=12 fail=0 total=12`。 |
| 协作者权限冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs` | 首次在连续跑完整套冒烟时被公开 auth 限流拦下，`editor` 注册返回 `429 Rate limit exceeded`。已给协作者冒烟脚本的注册动作增加 `429` 退避重试后单独重跑，通过，`pass=11 fail=0 total=11`。 |

## 权限场景验证结论

- 未共享前，viewer 访问 owner 草稿返回 `404`。
- owner 可添加 viewer 与 editor，并能列出协作者。
- viewer 可在草稿列表看到共享文档，可读取文档，但 `PATCH /doc-creation/drafts/:id` 返回 `403`。
- editor 可编辑共享文档，并创建新 revision。
- editor 不能管理协作者，当前返回 `404`，避免暴露 owner 文档存在性。
- owner 移除 viewer 后，viewer 再访问共享文档返回 `404`。

## P 级风险验证

- 权限风险：读写路径已通过单测与冒烟覆盖 owner/viewer/editor 的关键差异。
- 兼容风险：owner 原有草稿列表、编辑、版本、发布、图表、preset 冒烟全部通过。
- 回滚方案：可回滚 Stage 8 的 doccreation service/handler/dto、前端协作者面板与专项脚本；不涉及新增数据库表结构，回滚不需要数据迁移。
- 灰度建议：先只向内部用户开放协作者管理入口；重点观察 `403/404` 比例、共享草稿列表响应时间、`document_collaborators` 写入量。
- 监控观察点：auth 限流命中、`/doc-creation/drafts/:id/collaborators` 错误率、文档 `PATCH` 的 `403` 错误率、共享列表查询耗时。

## 未纳入本阶段的边界

- 本阶段闭环的是文档级协作者权限，不包含邀请链接、评论线程、实时协同编辑光标或冲突合并。
- Doc Agent 计划生成和 proposal apply 的协作者权限仍维持 owner-first 语义；后续若要开放给 editor，需要独立处理 proposal 归属、审计人与自动应用边界。
