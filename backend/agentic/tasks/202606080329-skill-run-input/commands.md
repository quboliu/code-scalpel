# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,180p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构改进 skill 工作流 | 成功 |
| 2 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，`main` 与 `origin/main` 同步 |
| 3 | `sed -n '50,120p' docs/adr/0016-unified-agent-harness.md` | 读取统一 Agent Harness 对 Skill 的约束 | 成功 |
| 4 | `sed -n '240,390p' pkg/agent/engine.go` | 查看 `RunSkill` / `RunSkillGlobal` 当前实现 | 成功 |
| 5 | `rg -n "parseInputJSON\\(|source_job_id|output_language|goal :=|prepareFreeformSkillOptions|CreateCardSession|RunSkill\\(" pkg/agent pkg/api/doccreation internal -g '*.go'` | 搜索 Skill run 输入字段分布 | 成功 |
| 6 | `sed -n '160,225p' pkg/agent/session.go` | 查看 `CreateCardSession` 对解析结果的消费 | 成功 |
| 7 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606080329` |
| 8 | `mkdir -p agentic/tasks/202606080329-skill-run-input` | 创建任务文档目录 | 成功 |
| 9 | `gofmt -w pkg/agent/engine.go pkg/agent/engine_test.go` | 格式化 Go 代码 | 成功 |
| 10 | `go test ./pkg/agent ./pkg/api/doccreation` | 验证 agent 与 doc creation 目标包 | 成功 |
| 11 | `git diff --check` | 检查 diff 空白问题 | 成功 |
| 12 | `git diff -- pkg/agent/engine.go pkg/agent/engine_test.go` | 复核代码差异范围 | 成功 |
| 13 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 重建并重启后端容器，部署当前改动 | 成功；`server` 已重建并重启，compose 顺带 recreate `decompiler` |
| 14 | `docker ps --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'` | 检查后端容器状态 | 成功，`codescalpel-server` 为 healthy |
| 15 | `curl -fsS http://localhost:8080/health` | 检查 API 健康端点 | 成功，返回 `{"service":"code-scalpel-api","status":"healthy"}` |
