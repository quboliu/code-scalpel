# 05 交付总结

## 交付内容

- 在 `CONTEXT.md` 增补 `Doc Agent prompt draft（Doc Agent Prompt 草稿）` 领域词。
- 在 `pkg/api/doccreation/agent_input.go` 新增包内私有 `docAgentPromptDraft` Module，集中处理 `goal` 与 `instructions`。
- 将 `replace_range`、写作范式指导、整篇文档包装从 raw map mutation 改为 prompt draft 叠加。
- 保留 `document_template`、`selection`、source project、diagram set 等结构化 input 的既有字段。
- 在 `pkg/api/doccreation/agent_request_test.go` 增加 `replace_range` + template 场景测试，确认选区 prompt 不被写作范式或整篇文档包装覆盖。

## 验收结论

已闭环。公开 Interface、DTO、数据库 schema、agent skill slug 与 prompt 文案保持不变；本轮只把 Doc Agent input 中 `goal` / `instructions` 的 prompt 叠加规则集中到 `docAgentPromptDraft`，提高 prompt 行为的 Locality 和测试 Leverage。

验证已通过：

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `git diff --check`
- `go build -o /tmp/code-scalpel-server-check ./cmd/server`
- server 镜像构建与本机 / LAN health
- 真实 Chromium `/workbench/doc` console 冒烟，`CONSOLE_ERRORS: 0`

纪律结论：本任务没有执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、`git reset --hard`、删卷或清仓式 Git 清理命令。

## 后续建议

下一步建议再做一次横向收尾判断：doccreation 的 Proposal/Revision/Agent input 核心链路已经形成较深 Module；若剩余候选只是不改变 Interface 的拆函数，就停止后端重构，进入完整部署验收和前后端仓库拆分准备。
