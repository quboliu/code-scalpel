# 05 交付总结

## 交付内容

- 在 `CONTEXT.md` 增补 `Current Revision draft（当前 Revision 草稿）` 领域词，明确它绑定 Revision input 与 Document updates。
- 在 `pkg/api/doccreation/documents_revisions.go` 新增包内私有 `currentRevisionDraft` Module 和 `currentRevisionDraftFromBody(...)`。
- 将 `createCurrentRevisionWithDB` 的 Interface 从分离的 `revision + documentUpdates` 改为单个 `currentRevisionDraft`。
- 迁移手动编辑、创建 Document、Restore、Fork、DLP apply、Proposal apply 的 Revision 写入调用。
- 调整 `appliedProposalRevisionDraft`，让它输出 `currentRevisionDraft`，避免 Proposal writer 再拆分 Revision input 与 document updates。
- 补充 `TestCurrentRevisionDraftFromBodyBuildsRevisionAndDocumentUpdates`，并更新 current Revision helper 测试。

## 验收结论

已闭环。公开 Interface、DTO、数据库 schema 与用户可见行为保持不变；本轮只收窄包内 Revision 写入 Interface，把 snapshots 与 document updates 的同源规则集中到 `currentRevisionDraft` Implementation，提高 Locality 和 Leverage。

验证已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- 新 server 镜像部署与本机 / LAN health
- 真实 Chromium `/workbench/doc` console 冒烟，`CONSOLE_ERRORS: 0`

部署说明：第一次 compose build 因 Docker Hub `eclipse-temurin:21-jdk` metadata 请求超时失败，但 server 镜像已经成功构建；随后用 `--no-deps --force-recreate server` 只重启 server，验证通过。

纪律结论：本任务没有执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、`git reset --hard`、删卷或清仓式 Git 清理命令。

## 后续建议

下一步建议对 doccreation 的 Revision 写入链路做一次收尾审计：如果 `createCurrentRevisionWithDB`、`currentRevisionDraft`、`documentRevisionBody`、Proposal apply draft 之间已无明显浅 Interface，就把 doccreation 后端重构阶段收束，进入完整部署验收与前后端仓库拆分准备。
