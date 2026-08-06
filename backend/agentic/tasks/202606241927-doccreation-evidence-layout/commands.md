# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "sourceEvidenceRefs\|generationEvidenceRefs\|ensureCitationFootnotesInMarkdown\|citationEvidenceRefs\|evidenceFootnoteText\|nextEvidenceCitationID\|evidenceFallbackID\|evidenceFallbackLabel\|evidenceTemplateLabel\|proposalNamespaceChain\|shortEvidenceID" pkg/api/doccreation -g'*.go'` | 查看 evidence/provenance helper 调用面 | 成功 |
| 2 | `sed -n '700,980p' pkg/api/doccreation/service.go` | 查看 `service.go` evidence/provenance 尾段 | 成功，起始行偏后但覆盖大部分目标 helper |
| 3 | `rg -n "^func " pkg/api/doccreation/service.go` | 查看 `service.go` 剩余函数分布 | 成功 |
| 4 | `git status --short --branch` | 确认上一切片推送后工作区状态 | 成功，`main...origin/main` 干净 |
| 5 | `date +%Y%m%d%H%M && mkdir -p agentic/tasks/202606241931-doccreation-evidence-layout` | 生成任务 id 并创建目录 | 部分成功，`date` 输出 `202606241927`，目录时间后缀手输不一致 |
| 6 | `rmdir agentic/tasks/202606241931-doccreation-evidence-layout && mkdir -p agentic/tasks/202606241927-doccreation-evidence-layout` | 删除空的错误任务目录并创建正确目录 | 成功 |
| 7 | `apply_patch` | 创建本任务需求、现状、设计和初始命令记录 | 成功 |
| 8 | `sed -n '620,830p' pkg/api/doccreation/service.go` | 读取完整 evidence/provenance 目标代码段 | 成功 |
| 9 | `apply_patch` | 新增 `evidence.go` 并从 `service.go` 移动 evidence/provenance helper | 成功 |
| 10 | `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go && rg -n "func (sourceEvidenceRefs\|generationEvidenceRefs\|ensureCitationFootnotesInMarkdown\|citationEvidenceRefs\|evidenceFootnoteText\|nextEvidenceCitationID\|evidenceFallbackID\|evidenceFallbackLabel\|evidenceTemplateLabel\|proposalNamespaceChain\|shortEvidenceID)" pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go && wc -l pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go` | 格式化并确认目标函数迁移位置和文件体量 | 成功，目标均位于 `evidence.go`；`service.go` 674 行，`evidence.go` 206 行 |
| 11 | `go test -count=1 ./pkg/api/doccreation` | 运行 doccreation 聚焦测试 | 成功 |
| 12 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行相关 API/agent 包测试 | 成功 |
| 13 | `go build ./cmd/server && git ls-files --error-unmatch server >/dev/null 2>&1; printf '%s\n' $? && test -f server && rm server || true && git diff --check` | 构建 server、确认并删除未跟踪构建产物、检查 diff 空白错误 | 成功，`server` 未被 Git 跟踪，输出 `1` |
| 14 | `git diff --stat` | 查看 tracked diff 摘要 | 成功，显示 `service.go` 删除 199 行；新文件未跟踪尚不在 stat 内 |
| 15 | `git diff -- pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go \| sed -n '1,280p'` | 抽查代码搬迁 diff | 成功 |
| 16 | `git status --short` | 查看当前待提交文件 | 成功，包含 `service.go`、新任务文档和 `evidence.go` |
| 17 | `apply_patch` | 补齐验证、交付文档并更新命令记录 | 成功 |
| 18 | `git diff --check` | 提交前检查 diff 空白错误 | 成功 |
| 19 | `git status --short` | 查看提交前工作区状态 | 成功，包含 `service.go`、新任务文档和 `evidence.go` |
| 20 | `git diff --stat -- pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go agentic/tasks/202606241927-doccreation-evidence-layout` | 查看提交前 tracked diff 摘要 | 成功，仅显示已跟踪的 `service.go` 删除；新文件尚未暂存 |
| 21 | `git add agentic/tasks/202606241927-doccreation-evidence-layout pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go` | 暂存本任务改动 | 成功 |
| 22 | `git diff --cached --stat` | 查看 staged 摘要 | 成功 |
| 23 | `git diff --cached --check` | 检查 staged diff 空白错误 | 成功 |
| 24 | `git status --short` | 确认 staged 范围 | 成功，仅本任务文件 |
| 25 | `git commit -m "refactor(doccreation): 拆出 evidence 文件" -m "task: 202606241927-doccreation-evidence-layout"` | 创建本任务提交 | 成功 |
| 26 | `GIT_SSH_COMMAND="ssh -o ConnectTimeout=20" git push` | 推送本任务提交到远端 | 成功 |
| 27 | `git status --short --branch && git log -5 --oneline --decorate && wc -l pkg/api/doccreation/service.go pkg/api/doccreation/evidence.go` | 最终确认远端同步、提交历史和切分后体量 | 成功，`main...origin/main` 干净，`service.go` 674 行，`evidence.go` 206 行 |
