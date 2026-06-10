# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | git clone nousresearch/hermes-agent | 参照 cron 实现 | 成功（/tmp/hermes-agent） |
| 2 | GitHub API + raw 抓 cron/jobs.py scheduler.py | 读调度/job schema | 成功 |
| 3 | 2×Explore subagent 运行级探查集成点 | headless agent/工具注册/队列/UI | 成功，file:line 落 02 |
| 4 | date / grep 迁移机制+worker mode | 定位 AutoMigrate + cmd/worker | 成功 |
| 5 | go build ./... (各切片后) | 编译验证 | ✅ 全绿 |
| 6 | go test ./pkg/routine/... | schedule 解析 + 防自我复制单测 | ✅ ok |
| 7 | npx tsc --noEmit (web/app) | 前端类型检查 | ✅ 0 error |
| 8 | scripts/test-stack.sh up-full（隔离全栈 18080） | 起栈建镜像 | ✅ seeded ready |
| 9 | curl 8 步 live 冒烟（迁移/handler/触发/护栏/agentic/对账/调度） | 症状级验证 | ✅ 全通过（含调度 162s 命中） |
| 10 | docker exec psql 查 surface/task_type | 会话隔离确认 | ✅ surface=routine |
| 11 | scripts/test-stack.sh down | 焚栈，主栈未碰 | ✅ down -v |
