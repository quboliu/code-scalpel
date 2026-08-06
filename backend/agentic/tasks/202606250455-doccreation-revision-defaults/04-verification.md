# 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`

## 实际结果

- `rg` 检查：生产 Revision 构造点均通过 `documentRevisionWithDefaults`，重复默认字段从 caller 中移除。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- 核心运行栈重部署：`server`、`frontend`、`hocuspocus`、`decompiler`、`plantuml-server`、`d2-renderer`、`mermaid-renderer` 均重新 build / recreate 并启动成功。
- 后端健康检查：`curl -fsS http://localhost:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- 前端 HTTP 检查：`curl -fsSI http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- Puppeteer 浏览器冒烟：真实 Chromium 打开 7 个页面，`CONSOLE_ERRORS: 0`。

## 覆盖说明

- 新增 `TestDocumentRevisionWithDefaultsFillsEmptyFields`，验证空 `PatchJSON`、`SourceProjectIDs`、`DiagramUsages`、`ApplyMode` 会被填默认值。
- 新增 `TestDocumentRevisionWithDefaultsKeepsExplicitFields`，验证 Proposal/Restore/Fork 这类显式 source、diagram、auto apply 字段不会被覆盖。
- 既有手动编辑、DLP、Restore、Proposal apply 测试继续通过。
- 浏览器冒烟覆盖：
  - `/`
  - `/workbench/doc`
  - `/workbench/draw`
  - `/doc-collections`
  - `/diagram-sets`
  - `/codesets`
  - `/codesets/new`
- 截图抽看：
  - `/tmp/code-scalpel-redeploy-workbench-doc.png`
  - `/tmp/code-scalpel-redeploy-workbench-draw.png`
  - `/tmp/code-scalpel-redeploy-codesets-new.png`

## 未处理告警

- 前端 Docker build 仍有既有 Node engine / deprecated package / `npm audit` 漏洞告警。
- Next.js build 仍有既有 React Hook dependency、`<img>`、ARIA 等 lint warning。
- 这些告警未在本切片处理；本切片只负责 Revision 默认字段重构与重部署冒烟闭环。
