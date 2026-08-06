# 04 验证记录

## 自动化验证

- `go test ./pkg/api/doccollection`：通过。
- `go test ./pkg/api ./pkg/api/doccollection`：通过。
- clean worktree 构建上下文中再次执行 `go test ./pkg/api ./pkg/api/doccollection`：通过。

## 部署验证

- 从 clean worktree 构建 `code-scalpel-server:latest`，避免带入后端主工作区其他未提交改动。
- 回到原 `deployments/docker-compose.yml` 所在目录执行 `docker compose up -d --no-build --force-recreate server`。
- `codescalpel-server` 容器状态：`healthy`。

## 接口冒烟

使用 demo 账号登录后请求真实接口：

- `GET /api/v1/document-collections`：通过。
- `GET /api/v1/document-collections/:id/documents`：通过。
- `GET /api/v1/documents/:id/preview`：通过，返回 `summary_source=llm`、`summary_length=101`、`image_count=1`。

## 前端联动冒烟

在 v1 `:3000` 页面用 Chromium CDP 验证：

- `/doc-collections` 展开态 Preview 右栏可见，宽度 360px。
- 标题下方显示摘要。
- 图片区域存在；当前默认选中文章无图片时显示空状态。
- 点击收起后右侧变成 44px 窄栏，并显示展开入口。
