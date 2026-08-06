# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `command -v claude && claude --version` | 确认本机 Claude CLI 可用 | 成功，版本 2.1.198 |
| 2 | `claude -p ...` | 与本机 Claude 讨论 Temporal 与 artifact 执行层方案 | 成功，结论是不把 Temporal 作为 artifact 第一阶段 |
| 3 | `date +%Y%m%d%H%M` | 生成任务号 | 成功，得到 202607030439 |
| 4 | `git status --short --branch` | 查看后端工作树状态 | 成功，当前分支 clean |
| 5 | `rg ... pkg internal cmd tests` | 搜索 artifact / queue / worker 相关实现 | 成功 |
| 6 | `sed ... pkg/artifact/orchestrator.go pkg/artifact/processor.go` | 阅读 artifact 调度与处理实现 | 成功 |
| 7 | `docker exec codescalpel-postgres psql ... artifact_runs/jobs ...` | 查询目标项目 artifact run/job 状态 | 成功，确认存在 split-brain |
| 8 | `go test ./pkg/queue` | 队列 ownership filter 回归测试 | 通过 |
| 9 | `go test ./pkg/artifact` | artifact processor 回归测试 | 通过 |
| 10 | `go test ./pkg/worker` | worker recovery 调用验证 | 通过 |
| 11 | `go test ./cmd/worker` | worker 启动配置编译验证 | 通过 |
| 12 | `go test ./pkg/api/artifact ./pkg/api/space ./pkg/hooks` | 相关 API / hook 包回归验证 | 通过 |
| 13 | `go test ./pkg/...` | 后端核心包全量回归测试 | 通过 |
| 14 | `docker compose -f deployments/docker-compose.yml build ...` | 重建 worker 镜像 | Go/generation/TS/Java 镜像成功；Joern 下载过慢被中断 |
| 15 | `docker compose -f deployments/docker-compose.yml up -d --force-recreate --no-deps ...` | 部署核心 worker / generation worker | 成功 |
| 16 | `docker compose -f ...polyglot... stop worker-polyglot-runtime` | 暂停被镜像标签冲突影响的 polyglot worker | 成功 |
| 17 | `docker build -f ...polyglot.../Dockerfile.worker -t code-scalpel-worker-polyglot:latest ...` | 为 polyglot worktree 构建独立镜像 tag | 成功 |
| 18 | `docker compose -f polyglot-compose -f .tmp/.../polyglot-image-override.yml up -d ...` | 使用独立镜像恢复 polyglot worker | 成功 |
| 19 | `docker compose -f deployments/docker-compose.yml config worker-c-runtime worker-cpp-runtime worker-python-runtime worker-rust-runtime >/dev/null` | 验证 Joern additional context 配置 | 通过 |
| 20 | `bash -n scripts/prefetch-joern-cli.sh` | 验证 Joern 预下载脚本语法 | 通过 |
| 21 | `docker logs --since ... codescalpel-generation-worker` | 观察 artifact processor / recovery | 成功，worker pool 正在消费 |
| 22 | `docker exec codescalpel-postgres psql ... target project ...` | 验证目标项目状态 | 成功，恢复为一致 pending/pending |
| 23 | `go test ./pkg/artifact` | 验证历史 failed dependency 下 pending profile 收敛测试 | 通过 |
| 24 | `go test ./pkg/...` | 后端 pkg 全量回归 | 通过 |
| 25 | `docker compose -f deployments/docker-compose.yml build worker generation-worker` | 重新构建包含最新 reconciler 的主 worker 镜像 | 成功 |
| 26 | `docker compose -f deployments/docker-compose.yml up -d --force-recreate --no-deps worker generation-worker` | 重新部署主 worker 与 generation-worker | 成功 |
| 27 | `docker exec codescalpel-postgres psql ... pending_profiles_with_failed_dependency ...` | 验证真实库历史 pending profile 收敛 | 成功，数量从 1 变 0 |
| 28 | `docker exec codescalpel-postgres psql ... claimable_pending_before_target ...` | 查询目标项目前方 artifact backlog | 成功，目标前方有 78 条可 claim pending |
| 29 | `docker exec codescalpel-postgres psql ... UPDATE jobs SET priority=0 ... target project ...` | 将用户正在查看的目标项目 artifact job 提升到队首 | 成功，更新 4 条 |
| 30 | `docker compose -f deployments/docker-compose.yml config generation-worker >/dev/null` | 验证 generation-worker 并发配置 | 通过 |
| 31 | `docker compose -f deployments/docker-compose.yml up -d --force-recreate --no-deps generation-worker` | 以 `ARTIFACT_WORKER_CONCURRENCY=8` 重启 generation-worker | 成功 |
| 32 | `docker exec codescalpel-generation-worker printenv ARTIFACT_WORKER_CONCURRENCY WORKER_MODE` | 验证运行容器配置 | 成功，输出 8 / generation |
| 33 | `docker exec codescalpel-postgres psql ... target project artifact status ...` | 验证目标项目最终 artifact 状态 | 成功，四个 track 均 succeeded/success |
