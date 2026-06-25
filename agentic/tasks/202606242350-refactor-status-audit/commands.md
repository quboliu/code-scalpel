# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取重构架构审视 skill 指令 | 成功 |
| 2 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Implementation 等术语规则 | 成功 |
| 3 | `git status --short --branch` | 核对工作区和远端同步状态 | 成功，工作区干净且 `main` 对齐 `origin/main` |
| 4 | `git log --oneline --decorate -12` | 核对最近重构提交 | 成功 |
| 5 | `find agentic/tasks -maxdepth 1 -mindepth 1 -type d \| sort \| tail -20` | 查看最近任务目录 | 成功 |
| 6 | `wc -l pkg/api/doccreation/distill.go ... pkg/api/doccreation/web_search.go` | 统计当前主要热点文件尺寸 | 成功 |
| 7 | `sed -n '34,70p' CONTEXT.md` | 核对写作范式与蒸馏领域语言 | 成功 |
| 8 | `sed -n '1,120p' docs/adr/0011-document-template-as-writing-paradigm.md` | 核对 Document Template as Writing Paradigm ADR | 成功 |
| 9 | `functions.get_goal` | 核对当前长期重构目标状态 | 成功，目标为 active |
| 10 | `find agentic/tasks -maxdepth 1 -mindepth 1 -type d -name '20260624*' \| wc -l` | 统计当日任务目录数量 | 成功 |
| 11 | `find agentic/tasks -maxdepth 2 -name 05-delivery.md -path 'agentic/tasks/20260624*' \| wc -l` | 统计当日闭环交付文档数量 | 成功 |
| 12 | `rg -n "go test -count=1 ./pkg/api/doccreation\|go test -count=1 ./pkg/api/... ./pkg/agent/...\|go build ./cmd/server\|git diff --check" agentic/tasks/202606242341-doccreation-distill-auto-select-layout/04-verification.md agentic/tasks/202606242341-doccreation-distill-auto-select-layout/commands.md` | 核对最近一刀验证记录 | 成功 |
| 13 | `find pkg/api/doccreation -maxdepth 1 -type f -name '*.go' -printf '%f\n' \| sort \| wc -l` | 统计 `doccreation` Go 文件数量 | 成功 |
| 14 | `find pkg/api/doccreation -maxdepth 1 -type f -name '*.go' -printf '%f\n' \| sort \| sed -n '1,80p'` | 查看 `doccreation` 当前文件布局 | 成功 |
| 15 | `date +%Y%m%d%H%M` | 生成本次状态审计 task-id 时间前缀 | 成功 |
| 16 | `mkdir -p agentic/tasks/202606242350-refactor-status-audit` | 创建本次状态审计任务目录 | 成功 |
| 17 | `apply_patch` | 新增本次状态审计交付文档与命令记录 | 成功 |
| 18 | `git status --short --branch` | 核对本次新增文件范围 | 成功，仅有本任务目录未跟踪 |
| 19 | `git diff --check` | 检查空白问题 | 成功 |
| 20 | `git diff --stat` | 查看已跟踪文件差异统计 | 成功，无已跟踪差异 |
