# 验证记录

## 单元测试

- `go test ./pkg/queue`：通过。
- `go test ./pkg/artifact`：通过。
- `go test ./pkg/worker`：通过。
- `go test ./cmd/worker`：通过。
- `go test ./pkg/api/artifact ./pkg/api/space ./pkg/hooks`：通过。
- `go test ./pkg/...`：通过。

## 构建 / 配置验证

- `docker compose -f deployments/docker-compose.yml build worker generation-worker worker-ts-runtime worker-java-runtime ...`：普通 Go worker、generation worker、TS worker、Java/Soot worker 构建成功；Joern worker 因 2GB GitHub 下载过慢被中断，未完成重建。
- `docker compose -f deployments/docker-compose.yml config worker-c-runtime worker-cpp-runtime worker-python-runtime worker-rust-runtime >/dev/null`：通过，Joern `additional_contexts` 配置可解析。
- `bash -n scripts/prefetch-joern-cli.sh`：通过。

## 部署验证

- 已重启 `codescalpel-generation-worker`、`codescalpel-worker`、`codescalpel-worker-ts`、`codescalpel-worker-java`。
- `codescalpel-worker-polyglot` 来自 polyglot worktree，原 compose 与主后端共用 `code-scalpel-worker:latest` 标签。重启时发现镜像标签冲突后，已单独构建 `code-scalpel-worker-polyglot:latest` 并用临时 override 恢复运行。
- Joern runtime worker（C/C++/Python/Rust）仍在旧 `code-scalpel-worker-joern:latest` 镜像上运行；本轮已修构建缓存，待本地 Joern zip 预置或网络下载完成后再重建。

## 数据状态验证

目标项目 `85a6c753-f0a7-44b7-aad2-76c52602aca2` 的 artifact 状态已经从 `run=running/job=pending` 的分裂状态恢复为一致的 `pending/pending`：

- enrich：pending / pending
- lexicon：pending / pending
- profile：pending / pending
- diagram：pending / pending

当前 artifact worker 正在消费队列前部任务，观察到 2 个 enrich 与 2 个 lexicon 同时处于 processing，说明新 worker pool 生效。目标项目还在等待队列前面的依赖任务完成。

补强历史脏状态收敛后，真实库中 `profile` pending/running 且 enrich/lexicon 已 failed 的数量从 1 降为 0。generation-worker 日志显示 `artifact stale recovery reconciled jobs count=1`，对应 profile run/job 被标记为 failed。
