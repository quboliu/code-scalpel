# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间戳 | 成功，`202606190512` |
| 2 | `git status --short --branch` | 确认主分支和工作区状态 | 成功，仅有两个既有无关脏文件 |
| 3 | `multi_agent_v1.spawn_agent` | 并行调研 Profile / Space 后端读取路径 | 启动 explorer `Linnaeus` |
| 4 | `multi_agent_v1.spawn_agent` | 并行调研 Cards Knowledge 前端展示能力 | 启动 explorer `Sagan` |
| 5 | `sed -n ... internal/models/project_space.go internal/models/artifact_run.go pkg/api/space/service.go` | 阅读 Space/Profile 模型与读取逻辑 | 成功 |
| 6 | `docker exec codescalpel-postgres psql ... artifact_runs/project_space_items` | 只读核对 live Profile / Space 数据 | 成功，确认 profile artifact 与 readme 文档存在 |
| 7 | `gofmt -w pkg/api/graph/...` | 格式化 Go 改动 | 成功 |
| 8 | `go test ./pkg/api/graph` | 后端 graph 包测试 | 成功 |
| 9 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 部署 server 到 3000 live 栈背后的 8080 API | 成功 |
| 10 | `curl /api/v1/projects/.../graph/knowledge` | 验证 API 文档资产数量和路径 | 成功，2148 nodes / 4593 edges，2 个文档资产节点 |
| 11 | `frontend-verify` 派生 puppeteer 脚本 | 真实浏览器验证 Cards Knowledge 画布 | 成功，DOM 渲染 2148 nodes / 4593 edges，2 个文档节点，console error 0 |
| 12 | `multi_agent_v1.close_agent` | 关闭 `Linnaeus` / `Sagan` | 成功 |
