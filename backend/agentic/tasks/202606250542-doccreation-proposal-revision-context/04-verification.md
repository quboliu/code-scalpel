# 04 验证记录

## 执行项

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
- `rg` 检查 Revision writer 不再分别调用三段 context helper。
- 核心服务重部署。
- Puppeteer 浏览器冒烟。

## 实际结果

- `go test -count=1 ./pkg/api/doccreation`：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`：通过。
- `go build ./cmd/server && rm -f server`：通过。
- `git diff --check`：通过。
- `rg` 检查结果：旧的 `sourceProjectIDsForProposalWithDB` / `templateVersionIDForProposalWithDB` / `diagramUsagesForProposalWithDB` 无残留引用；Revision writer 只调用 `proposalRevisionContextForProposalWithDB`。
- 核心服务重部署：`server`、`frontend`、`hocuspocus`、`decompiler`、`plantuml-server`、`d2-renderer`、`mermaid-renderer` 已使用 `--build --force-recreate` 重建并重启。
- Compose 状态：上述核心服务均启动，`server` 与 `decompiler` 为 healthy。
- API health：`{"service":"code-scalpel-api","status":"healthy"}`。
- 前端 HTTP：`http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- Puppeteer 浏览器冒烟：`/`、`/workbench/doc`、`/workbench/draw`、`/doc-collections`、`/diagram-sets`、`/codesets`、`/codesets/new` 均可打开并截图，`CONSOLE_ERRORS: 0`。
- 截图抽查：
  - `/tmp/code-scalpel-proposal-context-workbench-doc.png`
  - `/tmp/code-scalpel-proposal-context-workbench-draw.png`
  - `/tmp/code-scalpel-proposal-context-codesets-new.png`

## 覆盖说明

- 单元测试覆盖 Proposal apply 写 Revision 的直接 Seam，确认 patch context 优先于 Plan fallback。
- 相关包测试覆盖 `pkg/api` 与 `pkg/agent` 的编译和行为回归。
- 重部署覆盖实际运行镜像，而不是只验证本地二进制。
- Puppeteer 覆盖真实浏览器路径，包含登录态注入、页面加载、DOM 几何和 console error 收集。

## 未处理告警

- 前端镜像构建期间仍有 Node engine `EBADENGINE` warning，来源是当前 `node:18-alpine` 与部分依赖声明的 Node 20+/22+ 要求不一致；本次构建未失败，按既定策略暂不处理。
- 前端 `npm ci` 报告 `31 vulnerabilities (1 low, 12 moderate, 18 high)`；依赖漏洞治理不属于本切片，后续重构可能下掉相关模块，当前暂不修。
- Next build 有既有 React Hook dependency / a11y / `<img>` warning；均为 warning 级别，构建成功。本次不处理前端 lint 债。
