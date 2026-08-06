# 04 验证记录

## 待执行

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查生产 caller 是否仍手写 current Revision 推进组合逻辑
- 核心服务重部署
- Puppeteer 浏览器冒烟

## 实际结果

- `gofmt`：通过。
- `go test -count=1 ./pkg/api/doccreation`：通过。
- `rg` 检查：生产 caller 中只剩 `documents_revisions.go` helper 内写入 `current_revision_id`；`documents.go`、`documents_revision_actions.go`、`dlp.go`、`proposal_revision_write.go` 不再手写该字段。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `git diff --check`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- 核心运行栈重部署：`server`、`frontend`、`hocuspocus`、`decompiler`、`plantuml-server`、`d2-renderer`、`mermaid-renderer` 均重新 build / recreate 并启动成功。
- 后端健康检查：`curl -fsS http://localhost:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。
- 前端 HTTP 检查：`curl -fsSI http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- Puppeteer 浏览器冒烟：真实 Chromium 打开 7 个页面，`CONSOLE_ERRORS: 0`。

## 覆盖说明

- 新增 `createCurrentRevisionWithDB` 私有 Module，集中处理 Revision 默认字段、parent 快照、Revision 创建、Document updates、`current_revision_id` 推进。
- 新增 `documentUpdatesWithCurrentRevision`，复制 caller updates 后补当前 Revision 指针，避免原地污染输入 map。
- 新增 `TestCreateCurrentRevisionWithDBAdvancesCurrentRevision`，验证：
  - 未显式传 `DocumentID` 时使用当前 Document ID。
  - 未显式传 `ParentRevisionID` 时使用写入前 current Revision 快照。
  - Document 内存对象和数据库中的 `current_revision_id` 均推进到新 Revision。
  - caller 传入的 updates map 不被原地修改。
- 新增 `TestCreateCurrentRevisionWithDBKeepsExplicitParent`，验证显式 parent 不被 helper 覆盖。
- 既有手动编辑、Create、Restore、Fork、DLP apply、Proposal apply 测试继续通过。
- 浏览器冒烟覆盖：
  - `/`
  - `/workbench/doc`
  - `/workbench/draw`
  - `/doc-collections`
  - `/diagram-sets`
  - `/codesets`
  - `/codesets/new`
- 截图抽看：
  - `/tmp/code-scalpel-current-revision-workbench-doc.png`
  - `/tmp/code-scalpel-current-revision-workbench-draw.png`
  - `/tmp/code-scalpel-current-revision-codesets-new.png`

## 未处理告警

- 前端 Docker build 仍有既有 Node engine / deprecated package / `npm audit` 漏洞告警。
- Next.js build 仍有既有 React Hook dependency、`<img>`、ARIA 等 lint warning。
- GitHub push 阶段预期仍会报告既有 Dependabot 漏洞，本切片不处理依赖安全债。
