# 命令记录：M4 P2 事件总线、脚本资产与 Hook

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && pwd && rg --files \| sed -n '1,160p'` | 获取 task-id 时间前缀、确认工作目录、初步文件清单 | 成功，task-id 前缀为 `202606120415` |
| 2 | `sed -n '1,260p' docs/adr/0022-memory-and-sedimentation.md` | 阅读 ADR 0022 指定章节 | 成功，确认 P2 范围 |
| 3 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查看任务模板 | 成功，模板无 `commands.md` |
| 4 | `find pkg -maxdepth 2 -type f \| sort \| sed -n '1,240p'` | 查看 pkg 结构 | 成功 |
| 5 | `rg -n "type .*Job\|job_type\|generation-worker\|worker\|routine\|PublishPointer\|artifact\|Scope\|jobs" pkg internal cmd scripts/migrations \| sed -n '1,240p'` | 定位 jobs、worker、artifact、routine、assets 接缝 | 成功 |
| 6 | `sed -n ... pkg/queue/postgres_queue.go pkg/worker/incremental.go pkg/artifact/processor.go pkg/assets/scope.go pkg/routine/service.go pkg/routine/dispatcher.go` | 阅读关键实现 | 成功 |
| 7 | `sed -n ... pkg/worker/incremental_executor.go internal/models/job.go internal/models/artifact_run.go internal/models/routine.go cmd/server/main.go pkg/assets/publish_pointer.go` | 阅读分析成功、模型、server、publish 接缝 | 成功 |
| 8 | `mkdir -p agentic/tasks/202606120415-m4-p2-events-hooks && cp ...` | 创建任务目录与复制模板 | 成功，`commands.md` 模板不存在 |
| 9 | `gofmt -w ...` | 格式化新增和修改的 Go 文件 | 成功 |
| 10 | `GOCACHE=/tmp/codescalpel-gocache go test ./pkg/events ./pkg/scripts ./pkg/hooks ./pkg/assets ./pkg/artifact ./pkg/worker ./pkg/routine ./pkg/api/scriptasset ./pkg/api/hookapi` | 定向测试新增包和接线包 | 首次失败：新增测试误用 `gorm.io/driver/sqlite`，`go.sum` 缺条目 |
| 11 | `rg -n "gorm.io/driver/sqlite\|modernc.org/sqlite\|go-sqlite3" go.mod go.sum` | 确认仓库既有 sqlite 依赖 | 成功，仓库使用 `github.com/glebarez/sqlite` / `modernc.org/sqlite` |
| 12 | `gofmt -w pkg/events/events_test.go pkg/hooks/dispatcher_test.go && GOCACHE=/tmp/codescalpel-gocache go test ...` | 修正测试驱动后重跑定向测试 | 第二次失败：SQLite 不支持模型 tag 的 `DEFAULT gen_random_uuid()` |
| 13 | `gofmt -w pkg/events/events_test.go pkg/hooks/dispatcher_test.go && GOCACHE=/tmp/codescalpel-gocache go test ...` | 测试改为手写最小 DDL 后重跑定向测试 | 成功 |
| 14 | `GOCACHE=/tmp/codescalpel-gocache go build ./...` | 全量构建验证 | 成功 |
| 15 | `GOCACHE=/tmp/codescalpel-gocache go test ./...` | 全量单测验证 | 成功 |
| 16 | `rg -n "t\\.Skip\|Skip\\(" pkg/events pkg/scripts pkg/hooks pkg/api/scriptasset pkg/api/hookapi` | 检查新增测试路径无 `t.Skip` | 成功，无匹配 |
| 17 | `apply_patch /tmp/m4-p2-report.md` | 写交付报告 | 成功 |
