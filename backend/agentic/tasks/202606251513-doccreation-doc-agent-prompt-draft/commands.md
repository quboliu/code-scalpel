# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` / `rg --files pkg/api/doccreation | sort` / `wc -l pkg/api/doccreation/*.go | sort -n` / `rg -n "TODO|FIXME|HACK|重复|后续|manual|createCurrentRevisionWithDB|documentRevisionBody|Draft|draft|TODO" pkg/api/doccreation agentic/tasks/202606251*/05-delivery.md` / `rg -n "createCurrentRevisionWithDB\\(|currentRevisionDraftFromBody|documentUpdates\\(nil\\)|withSnapshots\\(" pkg/api/doccreation` | 收尾审计 doccreation 文件布局、长文件、后续建议和 Revision 写入残留调用 | 成功 |
| 2 | `sed -n ... pkg/api/doccreation/agent_input.go` / `plan_proposal_draft.go` / `proposal_execution.go` / `plans_generation_flow.go` / `agentic/tasks/202606251257-doccreation-agent-request-context/05-delivery.md` | 阅读 Doc Agent input 与生成链路 | 成功 |
| 3 | `sed -n '1,360p' pkg/api/doccreation/agent_request_test.go` / `rg -n "docAgentInput|buildFullDocumentAgentGoal|replace_range|document_template|写作范式|instructions" pkg/api/doccreation/*test.go pkg/api/doccreation` / `sed -n '1,260p' pkg/api/doccreation/agent_request.go` / `sed -n '1,180p' pkg/api/doccreation/agent_runner.go` | 阅读现有测试、request context 和 runner | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，`202606251513` |
| 5 | `mkdir -p agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft` | 创建任务目录 | 成功 |
| 6 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令记录文档 | 成功 |
| 7 | `sed -n '80,220p' pkg/api/doccreation/shared_helpers.go` / `sed -n '220,320p' pkg/api/doccreation/shared_helpers.go` / `rg -n "type planSelectionAnchor|parsePlanSelectionAnchor|SelectedText" pkg/api/doccreation -S` / `sed -n '1,125p' pkg/api/doccreation/markdown_patch.go` | 阅读 replace_range selection anchor 结构 | 成功 |
| 8 | `apply_patch` | 增补 Doc Agent prompt draft 领域词，新增 prompt draft Module，迁移 `docAgentInput` 并补 replace_range + template 测试 | 成功 |
| 9 | `gofmt -w pkg/api/doccreation/agent_input.go pkg/api/doccreation/agent_request_test.go && go test -count=1 ./pkg/api/doccreation` | 格式化并执行 doccreation 包级测试 | 成功 |
| 10 | `git diff --stat` / `git diff -- CONTEXT.md pkg/api/doccreation/agent_input.go pkg/api/doccreation/agent_request_test.go` / `rg -n "docAgentPromptDraft|newDocAgentPromptDraft|withSelectionRewrite|withMarkdownParadigmGuidance|withStructuredParadigmGuidance|withFullDocumentPrompt|input\\[\\\"goal\\\"\\]|input\\[\\\"instructions\\\"\\]" pkg/api/doccreation/agent_input.go pkg/api/doccreation/agent_request_test.go CONTEXT.md` / `git status --short --branch` | 检查改动范围与结构 | 成功，生产代码只在 `applyTo` 写 prompt map 字段 |
| 11 | `go test -count=1 ./pkg/api/doccreation && go test -count=1 ./pkg/api/... ./pkg/agent/... && git diff --check && go build -o /tmp/code-scalpel-server-check ./cmd/server` | 执行包级、相关后端测试、空白检查与 server 编译 | 成功 |
| 12 | `sed -n '1,260p' .agents/skills/frontend-verify/SKILL.md` | 读取真实前端症状级验证 skill | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml build server && docker compose -f deployments/docker-compose.yml up -d --no-deps --force-recreate server` | 构建 server 镜像并仅重启 server 容器 | 成功 |
| 14 | `sleep 10 && docker compose -f deployments/docker-compose.yml ps server decompiler frontend && curl -fsS http://localhost:8080/health && printf '\n' && curl -fsS http://192.168.67.3:8080/health` | 检查服务状态与本机 / LAN health | 成功，server healthy |
| 15 | `node .agents/skills/frontend-verify/verify.cjs errors /workbench/doc` | 用真实 Chromium 对 `/workbench/doc` 执行 console error 冒烟 | 成功，`CONSOLE_ERRORS: 0` |
| 16 | `apply_patch` | 更新验证记录、交付总结与命令记录 | 成功 |
| 17 | `git diff --check` / `git status --short --branch` / `git diff --stat` / `sed -n '1,240p' agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft/04-verification.md` / `sed -n '1,220p' agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft/05-delivery.md` / `sed -n '1,320p' agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft/commands.md` | 提交前检查空白、范围与交付文档 | 成功 |
| 18 | `git add CONTEXT.md pkg/api/doccreation/agent_input.go pkg/api/doccreation/agent_request_test.go agentic/tasks/202606251513-doccreation-doc-agent-prompt-draft && git diff --cached --name-status && git diff --cached --stat && git diff --cached --check && git status --short --branch` | 暂存本任务重构和任务文档并检查暂存范围 | 成功 |
| 19 | `git commit -m "refactor(doccreation): 收拢 doc agent prompt draft" -m "task: 202606251513-doccreation-doc-agent-prompt-draft"` | 提交 Doc Agent prompt draft 重构 | 成功，提交 `52f720a0` |
