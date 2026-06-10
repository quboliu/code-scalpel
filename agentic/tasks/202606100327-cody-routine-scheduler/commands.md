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
| 8 | 隔离栈 live 冒烟（04 §8 步） | 症状级验证 | ⏳ 待执行 |
