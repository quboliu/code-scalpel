# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "seed-batch|polyglot|CS_SEED" code-scalpel ...` | 定位 seed 与 polyglot 相关路径 | 成功，确认正式 seed 路径不会返回 polyglot |
| 2 | `docker ps --format ...` | 查看当前后端与 worker 容器 | 成功，确认存在 polyglot worker |
| 3 | `docker exec codescalpel-postgres psql ... SELECT language,count(*) FROM projects ...` | 复现项目语言污染范围 | 成功，确认 `polyglot=36` |
| 4 | `docker exec codescalpel-postgres psql ... SELECT ... project_file_fingerprints ...` | 验证语言分布缺失 | 成功，确认 `seed-batch-*` fingerprint 为 0 |
| 5 | `rg --files ... seed-assets/codesets` | 逐仓库推断主语言并检查候选结果 | 成功 |
| 6 | `docker exec -i codescalpel-postgres psql ... UPDATE projects SET language=...` | 修复 33 个 `seed-batch-*` 污染项目语言 | 成功 |
| 7 | `go test ./internal/bootstrap ./pkg/api/project ./pkg/worker` | 验证目标包回归测试 | 成功 |
| 8 | `go test ./...` | 后端完整测试 | 成功 |
| 9 | `docker compose -f deployments/docker-compose.yml build server worker worker-java-runtime worker-rust-runtime worker-ts-runtime` | 构建后端相关镜像 | 中断：`worker-rust-runtime` 下载 `eclipse-temurin:21-jre` 基础层速度异常慢；server/worker/java/ts 已导出 |
| 10 | `docker compose -f deployments/docker-compose.yml up -d --no-build server worker worker-java-runtime worker-ts-runtime generation-worker` | 部署已构建的必要后端服务 | 成功 |
| 11 | `curl /health` + `/api/v1/projects?q=seed-batch` | 验证服务健康与项目语言 API 输出 | 成功 |
